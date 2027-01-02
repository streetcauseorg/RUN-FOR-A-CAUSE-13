from pg_fixture import postgres,form
from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
import json,re,secrets,subprocess,time,urllib.error,urllib.request
url="http://127.0.0.1:3026"
password=secrets.token_hex(12)
def node(env,*args,ok=True,**k):
 r=subprocess.run(["node",*args],env=env,capture_output=True,text=True,encoding="utf-8",**k)
 assert (r.returncode==0)==ok,r.stdout[-300:]+r.stderr[-900:]
 return r.stdout
def query(env,q):return json.loads(node(env,"tests/support/query.mjs",q))
class Client:
 def __init__(self,ip="198.51.100.1"):self.ip=ip;self.cookie=""
 def call(self,path,data=None,**headers):
  try:r=urllib.request.urlopen(urllib.request.Request(url+path,data=data,headers={"Origin":url,"Cookie":self.cookie,"Content-Type":"application/json","X-Forwarded-For":self.ip,**headers}),timeout=40)
  except urllib.error.HTTPError as e:r=e
  if r.headers["Set-Cookie"]:self.cookie=r.headers["Set-Cookie"].split(";")[0]
  self.headers=r.headers
  return r.status,r.read()
 def post(self,action,ok=200,**f):
  s,b=self.call("/api/account" if action in ("login","change") else "/api/portal",json.dumps(dict(f,action=action)).encode())
  assert s==ok,(action,f,s,b[:200])
  return json.loads(b)
 def view(self,name,ok=200,**k):
  s,b=self.call(f"/api/portal?view={name}"+"".join(f"&{a}={v}" for a,v in k.items()))
  assert s==ok,(name,k,s,b[:200])
  return json.loads(b)
with postgres() as base,TemporaryDirectory() as tmp,sync_playwright() as pw:
 env=dict(base,RFC_PAYMENTS="sandbox",RFC_BASE_URL=url,CRON_SECRET="c"*20)
 sql=lambda q:query(env,q)
 node(env,"lib/create-account.mjs","9000000000","ADMIN",input=password)
 sql("UPDATE rfc13.members SET email='admin@example.test' WHERE id='ADMIN' RETURNING id")
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3026"],env=env)
 try:
  for _ in range(40):
   try:urllib.request.urlopen(url+"/demo");break
   except OSError:time.sleep(.25)
  # browser protection, and requests from elsewhere
  guest=Client();guest.call("/")
  rules=guest.headers["Content-Security-Policy"]
  assert "frame-ancestors 'none'" in rules and "unsafe-inline" not in rules.split("script-src")[1].split(";")[0]
  assert guest.headers["X-Frame-Options"]=="DENY" and guest.headers["X-Content-Type-Options"]=="nosniff" and not guest.headers["X-Powered-By"]
  for path in ("/api/account","/api/portal","/api/import"):
   for origin in ("null","https://evil.test","rubbish"):assert guest.call(path,b"{}",Origin=origin)[0]==403,(path,origin)
  admin=Client();admin.post("login",login="9000000000",password=password)
  ids={}
  def add(key,n,level,parent):ids[key]=admin.post("add",name="Person "+key,phone=f"90000000{n:02d}",email=f"p{n}@example.test",college="Test",level=level,parent=ids.get(parent,"")).split()[-1]
  def ready(n,ip="198.51.100.1"):
   c=Client(ip);c.post("login",login=f"p{n}@example.test",password=f"90000000{n:02d}");c.post("change",password=f"90000000{n:02d}",next=password);c.post("terms");return c
  for row in [("L8",1,"L8",None),("L6",2,"L6","L8"),("L4",3,"L4","L6"),("L4b",4,"L4","L6"),("L2",5,"L2","L4"),("L2b",6,"L2","L4b"),("L1",7,"L1","L2"),("L1b",8,"L1","L2b")]:add(*row)
  seller,other,lead,top=ready(7),ready(8),ready(5),ready(1)
  # short numbers, and a receipt with everything on it
  def sale(who,**k):
   key=who.post("order",**dict(dict(name="Test Buyer",phone="9222222222",email="b@example.test",type="Pass",value=2,method="QR"),**k))
   Client().post("simulate",code=who.view("sale",id=key)["url"].split("code=")[1])
   return key
  first,gift=sale(seller),sale(seller,type="Donation",value=500)
  assert (first,gift)==("RFC13-P-00001","RFC13-D-00001"),(first,gift)
  receipt=seller.view("sale",id=gift)
  ticket=json.loads(Client().call("/api/portal?ticket="+receipt["token"])[1])
  assert ticket["payment"]==receipt["payment"] and ticket["volunteer"]=="Person L1" and "phone" not in ticket and "email" not in ticket
  # who may see what
  Client().view("sales",401)
  other.view("sale",400,id=first);lead.view("sale",400,id=first);admin.view("sale",id=first)
  lead.view("team",id=ids["L1"]);lead.view("team",400,id=ids["L1b"]);lead.view("team",400,id=ids["L4"]);other.view("team",400,id=ids["L1"])
  for name in ("people","seniors","config","audit","review"):
   for who in (seller,lead,top):who.view(name,400)
  seller.view("requests",400);seller.view("leaderboard",400);seller.view("report",400,kind="Volunteers");seller.view("constructor",400)
  assert seller.view("sales",q="%27%20OR%201%3D1")["rows"]==[]
  # lists come 50 at a time and are searched on the server
  sql(f"INSERT INTO rfc13.orders(id,owner,name,phone,email,type,units,method,status,created,expires,paid,provider) SELECT 'X'||g,'{ids['L1']}','Bulk '||g,'9222222222','b@example.test','Pass',1,'QR','Paid',g,g,g,'sandbox' FROM generate_series(1,118) g RETURNING id")
  pages=[seller.view("sales",p=p) for p in range(3)]
  assert [len(p["rows"]) for p in pages]==[50,50,20] and [p["more"] for p in pages]==[True,True,False] and len({r["id"] for p in pages for r in p["rows"]})==120
  assert [r["id"] for r in seller.view("sales",q="bulk+77")["rows"]]==["X77"]
  assert len(json.dumps(seller.view("brief")))<1500
  # change of level
  admin.post("level",400,id=ids["L2"],level="L1",parent=ids["L2b"]) # still has a team
  admin.post("level",400,id=ids["L1"],level="L2",parent=ids["L2b"]) # an L2 reports to an L4
  admin.post("level",400,id=ids["L1"],level="L6",parent=ids["L8"]) # there is already an L6
  admin.post("level",400,id=ids["L1"],level="Admin");lead.post("level",400,id=ids["L1"],level="L2",parent=ids["L4b"])
  admin.post("level",id=ids["L1"],level="L2",parent=ids["L4b"])
  assert seller.view("requests")["rows"]==[] and seller.view("dashboard")["user"]["level"]=="L2"
  assert lead.view("report",kind="All")["total"]==0 and len(seller.view("sales")["rows"])==50
  admin.post("handover",id=ids["L2"],parent=ids["L1"],ok=400) # nobody left to hand over
  admin.post("level",id=ids["L1"],level="L1",parent=ids["L2"])
  # wrong passwords: the guesser's network is stopped, the owner is not
  bad=lambda ip,ok=401:Client(ip).post("login",ok,login="9000000007",password="wrong-password")
  for _ in range(6):bad("203.0.113.1")
  bad("203.0.113.1",429)
  Client("198.51.100.1").post("login",login="9000000007",password=password)
  Client("203.0.113.9").post("login",login="9000000007",password=password)
  sql(f"INSERT INTO rfc13.limits VALUES('account:9000000007',30,{int(time.time()*1000)+600000}) ON CONFLICT(key) DO UPDATE SET n=30 RETURNING key")
  bad("203.0.113.77",429) # guesses spread over many networks
  Client("198.51.100.1").post("login",login="9000000007",password=password) # a network they have used before
  admin.post("resetPassword",id=ids["L1"])
  Client("203.0.113.1").post("login",login="p7@example.test",password="9000000007")
  # the level chosen at sign-in must match the account, and is named only after the right password
  picky=Client()
  assert picky.post("login",409,login="9000000001",password=password,level="Admin")=={"role":None,"level":"L8"} and not picky.cookie
  assert picky.post("login",401,login="9000000001",password="wrong-password",level="Admin")=={"role":None}
  picky.post("login",login="9000000001",password=password,level="L8")
  # registrations from one network
  def apply(n,ip,ok=200):return Client(ip).post("register",ok,name=f"Applicant {n}",phone=f"92000{n:05d}",email=f"a{n}@example.test",college="Test",parent=ids["L2"],password=password,**form)
  apply(1,"192.0.2.1");sql("UPDATE rfc13.limits SET n=59 WHERE key LIKE 'register:%' RETURNING key")
  apply(2,"192.0.2.1");apply(3,"192.0.2.1",400);apply(3,"192.0.2.2")
  assert not sql("SELECT 1 FROM rfc13.limits WHERE key LIKE '%192.0.2%' OR key LIKE '%203.0.113%'")
  # monitoring
  health=lambda:(lambda r:(r[0],json.loads(r[1])["scheduler"]))(Client().call("/api/health"))
  cron=lambda:Client().call("/api/cron",b"{}",Authorization="Bearer "+"c"*20)[0]
  assert health()==(503,"late") and cron()==200 and health()==(200,"running")
  alerts=lambda:sql("SELECT body FROM rfc13.mail WHERE email='admin@example.test'")
  hour=int(time.time()//3600*3600000)
  report=lambda place:sql(f"INSERT INTO rfc13.problems(hour,place,code) VALUES({hour},'{place}','X') RETURNING place")
  assert not alerts();report("Email could not be sent");cron();cron();report("Server error");cron()
  assert len(alerts())==1 and "Email could not be sent" in alerts()[0]["body"]
  sql(f"UPDATE rfc13.problems SET alerted=alerted-3700000 WHERE alerted IS NOT NULL RETURNING place");cron()
  assert len(alerts())==2 and len(admin.view("review")["problems"])==2
  # new figures match the plain calculation, on random teams
  sql("INSERT INTO rfc13.members(id,name,level,parent,college,active) SELECT 'R'||g,'Random '||g,CASE WHEN g<=6 THEN 'L4' WHEN g<=26 THEN 'L2' ELSE 'L1' END,CASE WHEN g<=6 THEN '"+ids["L6"]+"' WHEN g<=26 THEN 'R'||(1+g%6) ELSE 'R'||(7+(g*7)%20) END,'C',CASE WHEN g%9=0 THEN 0 ELSE 1 END FROM generate_series(1,46) g RETURNING id")
  sql("INSERT INTO rfc13.orders(id,owner,name,phone,email,type,units,method,status,created,expires,provider) SELECT 'Y'||g,'R'||(1+(g*13)%46),'B','9','e',CASE WHEN g%3=0 THEN 'Donation' ELSE 'Pass' END,1+(g*5)%7,'QR',(ARRAY['Paid','Paid','Pending','Refunded','Failed'])[1+g%5],g,1,'sandbox' FROM generate_series(1,400) g RETURNING id")
  print(node(env,"tests/support/compare.mjs").strip())
  # backup, and a restore into an empty database
  print(node(env,"lib/backup.mjs",tmp).strip().splitlines()[-1])
  saved=next(Path(tmp).glob("rfc13-*.jsonl.gz"))
  node(env,"lib/restore.mjs",str(saved),ok=False) # never over existing records
  with postgres() as fresh:
   short=Path(tmp)/"short.gz";short.write_bytes(saved.read_bytes()[:-400]);node(fresh,"lib/restore.mjs",str(short),ok=False)
   node(fresh,"lib/restore.mjs",str(saved))
   for table in ("members","users","applications","orders","refunds","payment_issues","mail","settings","audit","problems"):
    look=f"SELECT md5(coalesce(string_agg(t::text,'|' ORDER BY t::text),'')) AS h,count(*)::int AS n FROM rfc13.{table} t"
    assert sql(look)==query(fresh,look),table
   assert query(fresh,"SELECT nextval('rfc13.pass_number') AS n")[0]["n"]=="2"
  # a backup from before registration at every level has no level or address, and still restores
  import gzip
  rows=[json.loads(x) for x in gzip.open(saved,"rt",encoding="utf-8")]
  for item in rows:
   for row in item.get("rows",[]):
    if item["table"] in ("members","applications"):row.pop("address")
    if item["table"]=="applications":row.pop("level");row.pop("accepted")
  older=Path(tmp)/"older.gz"
  with gzip.open(older,"wt",encoding="utf-8") as f:f.writelines(json.dumps(x)+"\n" for x in rows)
  with postgres() as fresh:
   node(fresh,"lib/restore.mjs",str(older));assert query(fresh,"SELECT DISTINCT level FROM rfc13.applications")==[{"level":"L1"}]
  # screens: addresses, Back, refresh, and pages that are not yours
  b=pw.chromium.launch();errors=[]
  def page(login,width=390):
   level=sql(f"SELECT m.level FROM rfc13.members m JOIN rfc13.users u ON u.volunteer=m.id WHERE u.phone='{login}'")[0]["level"]
   p=b.new_context(viewport=dict(width=width,height=844)).new_page();p.set_default_timeout(6000)
   p.on("pageerror",lambda e:errors.append(str(e)));p.on("console",lambda m:errors.append(m.text) if "Content Security" in m.text else None)
   p.goto(url+"/reports");p.select_option("[name=level]","L6");p.fill("[name=login]",login);p.fill("[name=password]",password);p.get_by_role("button",name="Sign in").click();p.get_by_text(f"Your account is {level}.",exact=False).wait_for();p.select_option("[name=level]",level);p.get_by_role("button",name="Sign in").click();p.wait_for_selector("nav");return p
  def nav(p,label):
   if p.locator(".menu-button").is_visible():p.locator(".menu-button").click()
   p.locator("nav a").filter(has_text=label).first.click()
  title=lambda p,t:p.get_by_role("heading",name=t,exact=True,level=1).wait_for()
  p=page("9000000008");title(p,"Reports") # signing in opens the address asked for
  nav(p,"My Sales");p.wait_for_url("**/sales");p.go_back();title(p,"Reports");p.go_forward();title(p,"My Sales");p.reload();title(p,"My Sales")
  p.goto(url+"/volunteers");title(p,"Page not available");p.goto(url+"/team/"+ids["L2"]);p.get_by_text("This volunteer is not in your team.").wait_for()
  assert p.goto(url+"/nothing-here").status==404
  p=page("9000000001",1440);nav(p,"My Team");p.get_by_text("Person L6").click();p.wait_for_url("**/team/"+ids["L6"]);p.get_by_text("Random 1",exact=False).first.click();p.reload();p.get_by_text("Reports to Person L6").wait_for();p.get_by_text("← Back to team").click();p.wait_for_url("**/team/"+ids["L6"])
  for width in (390,1440):
   p=page("9000000000",width)
   nav(p,"Transactions");title(p,"Transactions");p.get_by_text("Next 50").click();p.wait_for_url("**p=1");p.locator(".saleLine").nth(3).click();title(p,"Sale details");p.go_back();p.wait_for_url("**p=1");p.get_by_text("Previous 50").wait_for()
   p.fill("[type=search]","bulk 77");p.get_by_text("X77",exact=False).wait_for();p.reload();p.wait_for_selector(".saleLine");assert p.locator(".saleLine").count()==1
   nav(p,"Volunteers");title(p,"Volunteers");p.fill("[type=search]","p8@");p.get_by_text("1 volunteers",exact=True).wait_for();p.get_by_text("Edit or move").click()
   form=p.locator("form").filter(has=p.get_by_role("heading",name="Change level"));up=width==390
   form.locator("[name=level]").select_option("L2" if up else "L1");form.locator("[name=parent]").select_option(ids["L4b"] if up else ids["L2"])
   p.once("dialog",lambda d:d.accept());form.get_by_role("button").click();p.get_by_text(ids["L1b"]+" is now").wait_for()
   for label in ("Dashboard","Needs review","Settings","Add volunteer","Audit log"):
    nav(p,label);title(p,label);p.get_by_text("Loading...",exact=True).wait_for(state="detached")
    assert p.evaluate("document.documentElement.scrollWidth")<=width,(label,width)
  p=b.new_page();p.goto(url+"/checkout?ticket="+receipt["token"]);p.get_by_text(receipt["payment"]).wait_for()
  for text in ("RFC13-D-00001","Person L1"):assert text in p.locator("main").inner_text()
  p.goto(url+"/about");p.get_by_role("heading",name="About us").wait_for()
  assert not errors,errors
  b.close()
  print("Limits, level change, addresses, lists, totals, monitoring, backup and restore passed")
 finally:
  server.terminate()
  server.wait()
