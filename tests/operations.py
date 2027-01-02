from pg_fixture import postgres,form
from playwright.sync_api import sync_playwright
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
import base64,json,openpyxl,secrets,socketserver,subprocess,threading,time,urllib.error,urllib.request
url="http://127.0.0.1:3024"
password=secrets.token_hex(12)
sent,down=[],set()
# The first account is refused and the third has reached its daily limit, so the second must do the work.
banned,spent,used={"one@example.test"},{"three@example.test"},set()
class Smtp(socketserver.StreamRequestHandler):
 def handle(self):
  say=lambda s:self.wfile.write((s+"\r\n").encode())
  say("220 test");to="";user=""
  while line:=self.rfile.readline().decode().strip():
   word=line.upper()
   if word.startswith("EHLO"):say("250-test");say("250 AUTH PLAIN LOGIN")
   elif word.startswith("AUTH"):
    _,user,secret=base64.b64decode(line.split()[2]).decode().split("\0")
    say("235 ok" if secret=="abcdefgh" and user not in banned else "535 5.7.8 refused")
   elif word.startswith("MAIL") and user in spent:say("550 5.4.5 daily limit")
   elif word.startswith("RCPT"):
    to=line.split("<")[1].split(">")[0]
    say("451 try later" if to in down else "250 ok")
   elif word=="DATA":
    say("354 go");body=b""
    while (part:=self.rfile.readline())!=b".\r\n":body+=part
    sent.append((to,body.decode()));used.add(user);say("250 ok")
   elif word=="QUIT":say("221 bye");return
   else:say("250 ok")
class Server(socketserver.ThreadingTCPServer):daemon_threads=True
smtp=Server(("127.0.0.1",0),Smtp)
threading.Thread(target=smtp.serve_forever,daemon=True).start()
with postgres() as base,sync_playwright() as pw:
 env=dict(base,RFC_PAYMENTS="sandbox",RFC_BASE_URL=url,CRON_SECRET="c"*20)
 mailing=dict(env,SMTP_HOST="127.0.0.1",SMTP_USER="one@example.test",SMTP_PASS="abcdefgh",SMTP_USER_2="two@example.test",SMTP_PASS_2="ab cd ef gh",SMTP_USER_3="three@example.test",SMTP_PASS_3="abcdefgh",SMTP_FROM_NAME="Street Cause",SMTP_STUB=str(smtp.server_address[1]),NODE_OPTIONS="--import "+Path("tests/support/smtp.mjs").resolve().as_uri())
 def sql(q):
  r=subprocess.run(["node","tests/support/query.mjs",q],env=env,capture_output=True,text=True,encoding="utf-8")
  assert r.returncode==0,r.stderr[-400:]
  return json.loads(r.stdout)
 def account(secret):subprocess.run(["node","lib/create-account.mjs","9000000000","ADMIN"],env=env,input=secret.encode(),check=True,capture_output=True)
 account("forgotten-password");account(password) # the second run is the locked-out Admin's way back in
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3024"],env=mailing)
 class Client:
  cookie=""
  def call(self,path,data=None,**headers):
   try:r=urllib.request.urlopen(urllib.request.Request(url+path,data=data,headers={"Origin":url,"Cookie":self.cookie,"Content-Type":"application/json",**headers}),timeout=40)
   except urllib.error.HTTPError as e:r=e
   if r.headers["Set-Cookie"]:self.cookie=r.headers["Set-Cookie"].split(";")[0]
   return r.status,r.read()
  def post(self,action,ok=True,**f):
   s,b=self.call("/api/account" if action in ("login","change") else "/api/portal",json.dumps(dict(f,action=action)).encode())
   assert (s==200)==ok,(action,f,s,b[:200])
   return json.loads(b)
  def view(self,name="",**k):return json.loads(self.call("/api/portal"+(f"?view={name}"+"".join(f"&{a}={b}" for a,b in k.items()) if name else ""))[1])
 def wait(test,what):
  for _ in range(50):
   if test():return
   time.sleep(.1)
  raise AssertionError(what)
 try:
  for _ in range(40):
   try:urllib.request.urlopen(url+"/demo");break
   except OSError:time.sleep(.25)
  admin=Client();admin.post("login",login="9000000000",password=password)
  ids={}
  def add(key,n,level,parent,ok=True):
   r=admin.post("add",ok,name="Person "+key,phone=f"90000000{n:02d}",email=f"p{n}@example.test",college="Test",level=level,parent=parent)
   if ok:ids[key]=r.split()[-1]
  def ready(n):
   c=Client();c.post("login",login=f"p{n}@example.test",password=f"90000000{n:02d}");c.post("change",password=f"90000000{n:02d}",next=password);c.post("terms");return c
  for key,n,level,parent in [("L8",1,"L8",None),("L6",2,"L6","L8"),("L4",3,"L4","L6"),("L2",4,"L2","L4"),("L2b",5,"L2","L4"),("L1",6,"L1","L2")]:add(key,n,level,ids.get(parent,""))
  seller=ready(6)
  # emails leave without a click
  def sale():
   key=seller.post("order",name="Test Buyer",phone="9222222222",email="buyer@example.test",type="Pass",value=2,method="QR")
   Client().post("simulate",code=seller.post("detail",id=key)["url"].split("code=")[1])
   return key
  first=sale()
  wait(lambda:any(t=="buyer@example.test" and "ticket=" in b.replace("=3D","=") for t,b in sent),"pass email was not sent")
  wait(lambda:sql(f"SELECT state FROM rfc13.mail WHERE order_id='{first}'")[0]["state"]=="Sent","not marked sent")
  # resend, once a minute, by its seller only
  count=lambda:sum(t=="buyer@example.test" for t,_ in sent)
  n=count();seller.post("resend",id=first);seller.post("resend",False,id=first)
  wait(lambda:count()==n+1,"resend was not sent")
  other=ready(5);other.post("resend",False,id=first)
  book=openpyxl.load_workbook(BytesIO(admin.call("/api/export?kind=Pass")[1]))["Pass sales"]
  cells=dict(zip([c.value for c in book[1]],[c.value for c in book[2]]))
  assert cells["Pass emailed"] and cells["Last resend asked"] and not cells["Refunded"]
  # failures wait and retry, interrupted ones recover, refunded sales send nothing
  cron=lambda:json.loads(Client().call("/api/cron",b"{}",Authorization="Bearer "+"c"*20)[1])["mail"]
  wait(lambda:not sql("SELECT 1 FROM rfc13.mail WHERE state IN ('Queued','Sending')") or cron() and False,"queue did not empty")
  def mail(to,more="",values=""):return sql(f"INSERT INTO rfc13.mail(email,subject,body{more}) VALUES('{to}','Test','Body'{values}) RETURNING id")[0]["id"]
  state=lambda i:sql(f"SELECT state,tries,due,error FROM rfc13.mail WHERE id={i}")[0]
  down.add("down@example.test");bad=mail("down@example.test")
  assert cron()["failed"]==1 and state(bad)["state"]=="Queued" and "451" in state(bad)["error"] and int(state(bad)["due"])>time.time()*1000+50000
  assert cron()==dict(sent=0,failed=0,skipped=0)
  sql(f"UPDATE rfc13.mail SET due=0,tries=4 WHERE id={bad} RETURNING id")
  cron();assert state(bad)["state"]=="Failed"
  down.clear();admin.post("retryMail")
  wait(lambda:state(bad)["state"]=="Sent","failed email was not retried")
  stuck=mail("stuck@example.test",",state,started",",'Sending',1");fresh=mail("fresh@example.test",",state,started",f",'Sending',{int(time.time()*1000)}")
  sql(f"UPDATE rfc13.orders SET status='Refunded' WHERE id='{first}' RETURNING id");gone=mail("gone@example.test",",order_id",f",'{first}'")
  assert cron()==dict(sent=1,failed=0,skipped=1)
  assert [state(i)["state"] for i in (stuck,fresh,gone)]==["Sent","Sending","Skipped"]
  # passes first, and no email twice when copies run together
  sql("INSERT INTO rfc13.mail(email,subject,body,priority) SELECT 'bulk'||g||'@example.test','Bulk','Body',CASE WHEN g=150 THEN 1 ELSE 5 END FROM generate_series(1,150) g RETURNING id")
  start=len(sent)
  with ThreadPoolExecutor(2) as ex:done=sum(r["sent"] for r in ex.map(lambda _:cron(),range(2)))
  bulk=[t for t,_ in sent[start:]]
  assert done==150 and len(set(bulk))==150==len(bulk) and "bulk150@example.test" in bulk[:2],(done,len(bulk),bulk[:3])
  page=admin.post("mails",state="Sent",search="BULK",page=2)
  assert len(page["rows"])==50 and not page["more"] and "body" not in page["rows"][0]
  seller.post("mails",False)
  # only the working account sent anything, under the chosen name
  assert used=={"two@example.test"} and all("From: Street Cause <two@example.test>" in m for _,m in sent)
  # when no account works the email waits without using up a try, then goes out
  def send():
   r=subprocess.run(["node","--input-type=module","-e","import {database} from './lib/db.mjs';import {sendDue} from './lib/mail.mjs';const d=await database();console.log(JSON.stringify(await sendDue(d)));process.exit()"],env=mailing,capture_output=True,text=True);assert r.returncode==0,r.stderr;return json.loads(r.stdout)
  sql("INSERT INTO rfc13.mail(email,subject,body,created) VALUES('wait@example.test','s','b',1) RETURNING id")
  waiting_mail=lambda:sql("SELECT state,tries,due FROM rfc13.mail WHERE email='wait@example.test'")[0]
  banned.add("two@example.test");assert send()["sent"]==0
  row=waiting_mail();assert row["state"]=="Queued" and row["tries"]==0 and int(row["due"])>time.time()*1000+3000000,row
  banned.discard("two@example.test");sql("UPDATE rfc13.mail SET due=0 WHERE email='wait@example.test' RETURNING id");assert send()["sent"]>=1 and waiting_mail()["state"]=="Sent"
  # edit: clashes refused, first-time password follows the phone, sign-in moves with it
  add("new",7,"L1",ids["L2"])
  details=dict(name="Renamed",email="renamed@example.test",college="New College")
  admin.post("edit",False,id=ids["new"],phone="9000000006",**details)
  admin.post("edit",id=ids["new"],phone="9000000077",**details)
  Client().post("login",False,login="p7@example.test",password="9000000007")
  Client().post("login",login="renamed@example.test",password="9000000077")
  admin.post("edit",id=ids["L1"],name="Person L1",phone="9000000066",email="p6@example.test",college="Test")
  assert not seller.view().get("me")
  seller.post("login",login="9000000066",password=password)
  assert len(seller.view("sales")["rows"])==1
  for action in ("edit","move","handover","toggle","reassign","retryMail"):seller.post(action,False,id=ids["L2"],parent=ids["L2b"])
  # move: sales follow, wrong levels refused
  admin.post("move",False,id=ids["L1"],parent=ids["L4"]);admin.post("move",False,id=ids["L1"],parent=ids["L1"])
  admin.post("move",id=ids["L1"],parent=ids["L2b"])
  assert [o["id"] for o in other.view("report",kind="All")["rows"]]==[first]
  # a deactivated L2's requests can be reassigned or handed over
  def apply(n):Client().post("register",name=f"Applicant {n}",phone=f"91000000{n}",email=f"a{n}@example.test",college="Test",parent=ids["L2"],password=password,**form)
  apply(10);apply(11);admin.post("toggle",id=ids["L2"])
  waiting=admin.view("requests")["rows"];assert len(waiting)==2
  admin.post("decide",False,number=waiting[0]["number"],decision="Approve")
  admin.post("reassign",False,number=waiting[0]["number"],parent=ids["L4"])
  admin.post("reassign",number=waiting[0]["number"],parent=ids["L2b"]);admin.post("decide",number=waiting[0]["number"],decision="Approve")
  assert "1 people and 1 requests" in admin.post("handover",id=ids["L2"],parent=ids["L2b"])
  other.post("decide",number=waiting[1]["number"],decision="Approve")
  # everyone approved gets their login details, without the password itself
  for who,level,hint in (("a10","L1","The one you chose when you registered."),("a11","L1","The one you chose when you registered.")):
   letters=sql(f"SELECT subject,body FROM rfc13.mail WHERE email='{who}@example.test'");assert len(letters)==1,letters
   text=letters[0]["body"];assert text.startswith("Dear Applicant "+who[1:]+",\n\nCongratulations!") and text.endswith("Street Cause") and password not in text
   for line in ("Level: "+level,f"Email: {who}@example.test","Password: "+hint,"Sign in: "+url):assert line in text.split("\n"),(line,text)
  for level in ("L8","L6","L4","L2","L1"):assert sql(f"SELECT 1 FROM rfc13.mail x JOIN rfc13.members m ON m.email=x.email AND m.level='{level}' WHERE x.body LIKE '%Level: {level}%Password: Your mobile number.%'"),level
  # replace the L6
  add("L6b",8,"L6",ids["L8"],False);admin.post("toggle",id=ids["L6"]);add("L6b",8,"L6",ids["L8"])
  admin.post("handover",id=ids["L6"],parent=ids["L6b"]);admin.post("toggle",False,id=ids["L6"])
  assert sql(f"SELECT parent FROM rfc13.members WHERE id='{ids['L4']}'")[0]["parent"]==ids["L6b"]
  subprocess.run(["node","lib/migrate.mjs"],env=env,check=True,capture_output=True) # still repeatable with two L6 rows
  # screens
  apply_to=Client();apply_to.post("register",name="Screen Applicant",phone="9100000012",email="a12@example.test",college="Test",parent=ids["L2b"],password=password,**form)
  b=pw.chromium.launch();errors=[]
  for width in (390,1440):
   p=b.new_context(viewport=dict(width=width,height=900)).new_page();p.set_default_timeout(6000);p.on("pageerror",lambda e:errors.append(str(e)))
   p.goto(url);p.select_option("[name=level]","Admin");p.fill("[name=login]","9000000000");p.fill("[name=password]",password);p.get_by_role("button",name="Sign in").click();p.wait_for_selector("nav")
   def nav(label):
    if width<896:p.locator(".menu-button").click()
    p.locator("nav a").filter(has_text=label).first.click()
   fits=lambda:p.evaluate("document.documentElement.scrollWidth")<=width
   nav("Volunteers");p.fill("[type=search]",ids["new"]);p.get_by_text("1 volunteers",exact=True).wait_for();p.get_by_text("Edit or move").click()
   p.fill("[name=college]",f"College {width}");assert fits()
   p.get_by_text("Save details").click();p.get_by_text("Saved "+ids["new"]).wait_for();p.get_by_text(f"College {width}",exact=False).wait_for()
   p.fill("[type=search]","");p.locator("main select").first.select_option("Not signed in yet");wait(lambda:p.get_by_text("Has not chosen a password yet").count()==p.locator(".cards li").count()>1,"filter");assert p.get_by_text("Has not chosen a password yet").count()==p.locator(".cards li").count()>0
   nav("Email queue");p.locator("main select").select_option("Sent");p.get_by_text("Older").click();p.get_by_text("Newer").wait_for();assert fits()
   nav("Pending Approvals");p.get_by_text("Screen Applicant").wait_for();assert fits()
  p.get_by_role("button",name="Approve").click();p.get_by_text("Approved ·").wait_for()
  assert not errors,errors
  b.close()
  print("Email delivery, resend, editing, moving, handover, replacement and recovery passed")
 finally:
  server.terminate()
  server.wait()
  smtp.shutdown()
