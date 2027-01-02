from pg_fixture import postgres,form,photo
from PIL import Image
from playwright.sync_api import sync_playwright
import io,json,os,secrets,subprocess,time,urllib.error,urllib.request
url="http://127.0.0.1:3028"
password=secrets.token_hex(12)
levels=["L8","L6","L4","L2","L1"]
class Client:
 cookie=""
 def call(self,path,data=None):
  try:r=urllib.request.urlopen(urllib.request.Request(url+path,data=data,headers={"Origin":url,"Cookie":self.cookie,"Content-Type":"application/json"}),timeout=40)
  except urllib.error.HTTPError as e:r=e
  if r.headers["Set-Cookie"]:self.cookie=r.headers["Set-Cookie"].split(";")[0]
  return r.status,json.loads(r.read())
 def post(self,action,ok=200,**f):
  s,b=self.call("/api/account" if action in ("login","change") else "/api/portal",json.dumps(dict(f,action=action)).encode())
  assert s==ok,(action,f,s,b)
  return b
 def photo(self,number):
  try:r=urllib.request.urlopen(urllib.request.Request(url+f"/api/proof?number={number}",headers={"Cookie":self.cookie}),timeout=40)
  except urllib.error.HTTPError as e:return e.code
  assert r.headers["Content-Type"]=="image/jpeg" and "no-store" in r.headers["Cache-Control"]
  return r.read()
 def waiting(self):
  s,b=self.call("/api/portal?view=requests");assert s==200,b
  return b["rows"]
with postgres() as env,sync_playwright() as pw:
 subprocess.run(["node","lib/create-account.mjs","9000000000","ADMIN"],env=env,input=password.encode(),check=True,capture_output=True)
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3028"],env=dict(env,RFC_BASE_URL=url,RFC_PAYMENTS=""))
 try:
  for _ in range(40):
   try:urllib.request.urlopen(url+"/demo");break
   except OSError:time.sleep(.25)
  admin=Client();admin.post("login",login="9000000000",password=password,level="Admin")
  def apply(n,level,parent="",ok=200,**more):return Client().post("register",ok,name=f"Person {n}",phone=f"90000000{n:02d}",email=f"p{n}@example.test",college="Test",password=password,level=level,parent=parent,**dict(form,**more))
  def enter(n,level):
   c=Client();c.post("login",login=f"p{n}@example.test",password=password,level=level);assert c.call("/api/portal")[1]["me"]["terms"];return c
  # every field is needed, and only a JPEG of a sensible size is kept
  for bad in [dict(address=""),dict(address="x"*301),dict(accept=""),dict(proof=""),dict(proof="PHN2Zz4="*50),dict(proof=form["proof"]+"A"*420000),dict(proof=None)]:apply(1,"L8",ok=400,**bad)
  assert admin.waiting()==[]
  # before anyone has joined, the form says whose approval is missing
  first=pw.chromium.launch();p=first.new_page();p.goto(url+"/register")
  for level,senior in (("L1","L2"),("L2","L4"),("L4","L6"),("L6","L8")):p.select_option("[name=level]",level);p.get_by_text(f"Select your {senior}").wait_for();p.get_by_text(f"No {senior} has been approved yet").wait_for(state="attached")
  first.close()
  apply(1,"Admin",ok=400);apply(1,"L9",ok=400);apply(1,"L6",ok=400);apply(1,"L8","ADMIN",400)
  # each level is approved by the one above, in a single step
  ids,who={},{"Admin":admin}
  for n,level in enumerate(levels,1):
   senior=levels[n-2] if n>1 else ""
   assert ("Your "+senior if senior else "The Admin")+" must approve" in apply(n,level,ids.get(senior,""))
   Client().post("login",401,login=f"p{n}@example.test",password=password,level=level)
   boss=who[senior or "Admin"];rows=boss.waiting();assert [(r["name"],r["level"]) for r in rows]==[(f"Person {n}",level)]
   for other in who.values(): # nobody else in the chain may decide
    if other not in (boss,admin):assert other.waiting()==[] and other.photo(rows[0]["number"])==403;other.post("decide",400,number=rows[0]["number"],decision="Approve")
   number=rows[0]["number"];assert rows[0]["proof"] and rows[0]["address"]==form["address"]
   assert boss.photo(number)==admin.photo(number)==photo and Client().photo(number)==403
   ids[level]=boss.post("decide",number=rows[0]["number"],decision="Approve").split()[-1]
   who[level]=enter(n,level)
   assert boss.photo(number)==403 # deleted once decided
   boss.post("decide",400,number=rows[0]["number"],decision="Approve")
  assert who["L1"].call("/api/portal?view=requests")[0]==400
  s,me=who["L2"].call("/api/portal");assert me["manager"]=="Person 3"
  # one L8 and one L6, and the senior must be exactly one level up
  apply(11,"L8",ok=400);apply(11,"L6",ids["L8"],400)
  for level,parent in [("L4","L8"),("L2","L6"),("L1","L4"),("L2","")]:apply(11,level,ids.get(parent,""),400)
  # reject, apply again, and Admin may step in or pass a request on
  apply(12,"L4",ids["L6"]);number=who["L6"].waiting()[0]["number"];who["L6"].post("decide",number=number,decision="Reject");assert admin.photo(number)==403
  apply(12,"L4",ids["L6"]);second=admin.post("decide",number=admin.waiting()[0]["number"],decision="Approve").split()[-1]
  apply(13,"L2",ids["L4"]);number=admin.waiting()[0]["number"]
  admin.post("reassign",400,number=number,parent=ids["L2"]);admin.post("reassign",number=number,parent=second)
  other=enter(12,"L4");assert who["L4"].waiting()==[];other.post("decide",number=number,decision="Approve")
  # two people ask to be the next L8: only one can be approved
  admin.post("toggle",id=ids["L8"]);apply(14,"L8");apply(15,"L8");first,last=admin.waiting()
  admin.post("reassign",400,number=first["number"],parent=ids["L6"])
  admin.post("decide",number=first["number"],decision="Approve");admin.post("decide",400,number=last["number"],decision="Approve");admin.post("decide",number=last["number"],decision="Reject")
  # on a phone
  b=pw.chromium.launch();errors=[]
  def page():
   p=b.new_context(viewport=dict(width=390,height=844)).new_page();p.set_default_timeout(6000);p.on("pageerror",lambda e:errors.append(str(e)));return p
  p=page();p.goto(url);p.get_by_text("Register as a volunteer").wait_for();assert not p.locator("a[href='/demo']").count();p.get_by_text("Register as a volunteer").click();p.wait_for_url("**/register");p.wait_for_selector("[type=file]")
  assert p.locator("[name=level] option[disabled]").all_inner_texts()==["L6 (already filled)","L8 (already filled)"]
  clean=lambda p:not any(t in p.inner_text("body").lower() for t in ("test portal","test environment","fictional","test payments"))
  assert clean(p)
  p.select_option("[name=level]","L2");p.get_by_text("Your L4 must approve").wait_for()
  assert len(p.locator("[name=parent] option").all())==3
  p.select_option("[name=parent]",ids["L4"])
  for k,v in dict(name="Phone Person",phone="9000000020",email="a.very.long.name.p20@example.test",college="St. Francis College for Women",address="12 Long Road\nHyderabad 500001",password=password,confirm="something-else").items():p.fill(f"[name={k}]",v)
  submit=p.get_by_role("button",name="Submit")
  def choose(name,data):p.set_input_files("[type=file]",dict(name=name,mimeType="image/png",buffer=data),timeout=30000)
  choose("notes.png",b"not a picture");p.get_by_text("This file could not be opened").wait_for();assert not p.locator("img.proof").count()
  # a big, noisy photo must still end up small
  big=io.BytesIO();Image.frombytes("RGB",(3000,2200),os.urandom(3000*2200*3)).save(big,"PNG",compress_level=0);choose("id.png",big.getvalue());p.locator("img.proof").wait_for(timeout=20000)
  assert 1000<len(p.input_value("[name=proof]"))<=400000
  card=io.BytesIO();Image.new("RGB",(1600,1000),"#7fb2d9").save(card,"PNG");choose("id.png",card.getvalue());p.locator("img.proof").wait_for()
  p.check("[name=accept]");submit.click();assert p.evaluate("document.querySelector('[name=confirm]').validationMessage")=="The passwords do not match."
  p.fill("[name=confirm]",password)
  assert p.evaluate("document.documentElement.scrollWidth")<=390;p.screenshot(path="register.png",full_page=True)
  asked=[];p.once("dialog",lambda d:(asked.append(d.message),d.dismiss()));submit.click();p.wait_for_timeout(300)
  assert "Name: Phone Person" in asked[0] and "Email: a.very.long.name.p20@example.test" in asked[0] and len(admin.waiting())==0 # going back sends nothing and keeps the form
  assert p.input_value("[name=name]")=="Phone Person"
  p.once("dialog",lambda d:d.accept());submit.click();p.get_by_text("Your L4 must approve it before you can sign in.").wait_for()
  p=page();p.goto(url);p.select_option("[name=level]","L4");p.fill("[name=login]","p3@example.test");p.fill("[name=password]",password);p.get_by_role("button",name="Sign in").click();p.wait_for_selector("nav")
  p.locator(".menu-button").click();p.locator("nav a").filter(has_text="Pending Approvals (1)").click();p.get_by_text("Phone Person",exact=True).wait_for();assert p.evaluate("document.documentElement.scrollWidth")<=390;p.screenshot(path="register-requests.png",full_page=True)
  assert p.locator(".requests td").evaluate_all("x=>x.map(c=>c.dataset.label)")==["Name","Level","Phone","Email","College","Address","ID proof","Registered","Decision"]
  wide=b.new_page(viewport=dict(width=1900,height=800));wide.goto(url);wide.select_option("[name=level]","Admin");wide.fill("[name=login]","9000000000");wide.fill("[name=password]",password);wide.get_by_role("button",name="Sign in").click();wide.locator("nav a").filter(has_text="Pending Approvals").click();wide.locator(".requests th").first.wait_for();wide.wait_for_timeout(300)
  for width in (1366,1900):
   wide.set_viewport_size(dict(width=width,height=800));assert wide.evaluate("(()=>{const t=document.querySelector('.table');return t.scrollWidth<=t.clientWidth})()"),width
  wide.get_by_text("Give to another L4").click();wide.select_option("[name=parent]",second);wide.get_by_text("Give request").click();wide.get_by_text(f"({second})").wait_for();wide.get_by_text("Give to another L4").click() if not wide.locator("[name=parent]").is_visible() else None;wide.select_option("[name=parent]",ids["L4"]);wide.get_by_text("Give request").click();wide.get_by_text(f"({ids['L4']})").wait_for();wide.screenshot(path="register-requests-wide.png");wide.close();p.get_by_text("12 Long Road").wait_for()
  number=who["L4"].waiting()[0]["number"];shown=Image.open(io.BytesIO(who["L4"].photo(number)));assert shown.format=="JPEG" and shown.size==(1600,1000)
  box=p.locator("dialog.id-photo")
  def look():p.get_by_text("View ID proof").click();box.locator("img").wait_for();assert box.locator("img").evaluate("i=>i.decode().then(()=>i.naturalWidth)")==1600
  look();assert p.evaluate("document.documentElement.scrollWidth")<=390;p.screenshot(path="register-id.png");box.get_by_role("button",name="Close").click();box.wait_for(state="detached")
  look();p.keyboard.press("Escape");box.wait_for(state="detached")
  look();p.mouse.click(5,5);box.wait_for(state="detached")
  p.get_by_role("button",name="Approve").click();p.get_by_text("Approved ·").wait_for()
  c=Client();c.post("login",login="a.very.long.name.p20@example.test",password=password,level="L2")
  # Admin sees the address and can correct it, and every look at an ID is in the audit log
  s,people=admin.call("/api/portal?view=people&q=p20@");one=people["rows"][0];assert "500001" in one["address"]
  details={k:one[k] for k in ("id","name","phone","email","college")}
  assert admin.post("edit",**details)=="Nothing changed";admin.post("edit",**details,address="New place 1");admin.post("edit",400,**details,address="x")
  assert admin.call("/api/portal?view=people&q=p20@")[1]["rows"][0]["address"]=="New place 1"
  assert any(x["event"]=="Viewed ID proof" and x["actor"]==ids["L4"] for x in admin.call("/api/portal?view=audit")[1]["rows"])
  # someone the Admin adds has not seen the terms yet
  admin.post("add",name="Added Person",phone="9000000030",email="p30@example.test",college="Test",level="L1",parent=ids["L2"])
  c=Client();c.post("login",login="p30@example.test",password="9000000030",level="L1");c.post("change",password="9000000030",next=password)
  p=page();p.goto(url);p.select_option("[name=level]","L1");p.fill("[name=login]","p30@example.test");p.fill("[name=password]",password);p.get_by_role("button",name="Sign in").click();p.get_by_text("Buyers pay online through this portal.",exact=False).wait_for();assert clean(p);p.get_by_text("Accept terms and continue").click();p.wait_for_selector("nav");assert clean(p)
  # each level is offered only the level above it
  p=page();p.goto(url+"/register");p.wait_for_selector("[type=file]")
  for level,names in (("L1",["Person 4","Phone Person"]),("L2",["Person 3","Person 12"])):
   p.select_option("[name=level]",level);offered=p.locator("[name=parent] option").all_inner_texts()[1:]
   assert all(any(o.startswith(n+" ·") for o in offered) for n in names) and not any(o.startswith("Person 5") for o in offered),offered
  # on a computer
  p=b.new_page(viewport=dict(width=1440,height=900));p.goto(url+"/register");p.locator("[name=accept]").wait_for();p.screenshot(path="register-wide.png",full_page=True)
  assert not errors,errors
  b.close()
  print("Registration and single approval at every level passed")
 finally:
  server.terminate()
  server.wait()
