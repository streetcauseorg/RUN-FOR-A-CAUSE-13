from pg_fixture import postgres
from playwright.sync_api import sync_playwright
import os,subprocess,tempfile,time,secrets,urllib.parse,openpyxl
url="http://127.0.0.1:3021"
with postgres() as base,tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 env=dict(base,RFC_PAYMENTS="sandbox",RFC_BASE_URL=url)
 password=secrets.token_hex(14)
 subprocess.run(["node","lib/create-account.mjs","9000000000","ADMIN"],env=env,input=password.encode(),check=True)
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3021"],env=env)
 try:
  time.sleep(2)
  b=pw.chromium.launch()
  def client():
   c=b.new_context()
   c.set_default_timeout(5000)
   return c
  def post(c,action,ok=True,**fields):
   r=c.request.post(url+"/api/"+("account" if action in ("login","change") else "portal"),data={"action":action,**fields},headers={"Origin":url})
   assert r.ok==ok,(action,r.status,r.text()[:100])
   return r.json()
  admin=client()
  post(admin,"login",phone="9000000000",password=password)
  parent=""
  for i,level in enumerate(["L8","L6","L4","L2"],1):
   text=post(admin,"add",name="Leader "+level,level=level,parent=parent,phone="900000000"+str(i),password=password,email=level+"@example.test",college="Test College")
   parent=text.split()[-1]
   assert parent==f"V{i:04d}",parent
  volunteer=client()
  post(volunteer,"register",name="New Member",phone="9000000005",password=password,email="new@example.test",college="Test College",parent=parent)
  post(volunteer,"login",False,phone="9000000005",password=password)
  lead=client()
  post(lead,"login",phone="9000000004",password=password)
  post(lead,"terms",False)
  post(lead,"change",password=password,next=password+"L")
  post(lead,"terms")
  post(admin,"settings",L2_KIT="https://example.org/role")
  assert lead.request.get(url+"/api/resource?key=L2_KIT").json()["url"]=="https://example.org/role"
  post(lead,"decide",number=1,decision="Approve")
  post(lead,"decide",False,number=1,decision="Approve")
  p=volunteer.new_page()
  p.set_viewport_size(dict(width=390,height=844))
  p.on("pageerror",lambda e:print("browser error",e))
  p.goto(url)
  p.select_option('[name=level]',"L1")
  p.fill('[name=login]',"9000000005")
  p.fill('[name=password]',password)
  def click(text):p.get_by_text(text,exact=True).first.click()
  click("Sign in")
  click("Accept terms and continue")
  p.wait_for_selector("nav")
  post(volunteer,"settings",False)
  p.locator(".dash button").first.click()
  for key,val in dict(name="Test Buyer",email="test@example.test",phone="9000000007",value="3").items():p.fill('[name='+key+']',val)
  click("Continue to payment")
  p.wait_for_selector("a[href*='checkout']")
  link=p.locator("a[href*='checkout']").get_attribute("href")
  code=link.split("=")[1]
  buyer=b.new_page()
  buyer.goto(url+link)
  buyer.get_by_text("Simulate buyer payment").click(timeout=5000)
  buyer.wait_for_selector("img.code",timeout=5000)
  ticket=buyer.url.split("=")[1]
  shown=buyer.locator(".pass").inner_text()
  for text in ["Test Buyer","3","28 February 2027","To be confirmed","RFC13-P-","New Member"]:assert text in shown,(text,shown)
  post(volunteer,"simulate",False,code=code)
  post(volunteer,"admit",False,code=ticket,count=1)
  gate=admin.new_page()
  gate.goto(url)
  gate.get_by_text("Check-in",exact=True).first.click()
  assert not gate.get_by_text("camera",exact=False).count()
  gate.fill('[name=code]',ticket)
  gate.get_by_text("Check pass",exact=True).click()
  gate.get_by_text("0 admitted · 3 remaining").wait_for()
  gate.close()
  assert post(admin,"admit",code=ticket,count=2)["used"]==2
  post(admin,"admit",False,code=ticket,count=2)
  assert post(admin,"admit",code=ticket,count=1)["used"]==3
  assert volunteer.request.get(url+"/api/export?kind=Volunteers").status==403
  for kind,count in [("Pass",28),("Volunteers",39),("Donation",28)]:
   response=admin.request.get(url+"/api/export?kind="+kind)
   from io import BytesIO
   w=openpyxl.load_workbook(BytesIO(response.body()))
   assert w.worksheets[1].max_column==count
   w.close()
  p.reload() # refreshing stays on the sale
  p.get_by_role("heading",name="Sale details").wait_for()
  click("Menu")
  click("Dashboard")
  p.wait_for_selector(".bib strong")
  assert p.locator(".bib strong").inner_text()=="3"
  click("Menu")
  click("Reports")
  with p.expect_download() as dl:click("Download Excel")
  path=tmp+"/sales.xlsx"
  dl.value.save_as(path)
  w=openpyxl.load_workbook(path)
  assert w["All sales"]["J2"].value==300
  w.close()
  sales=lead.request.get(url+"/api/portal?view=report&kind=All").json()["rows"]
  assert len(sales)==1
  post(lead,"detail",False,id=sales[0]["id"])
  post(volunteer,"forgot",phone="9000000005")
  link=subprocess.check_output(["node","--input-type=module","-e","""import {database,one} from './lib/db.mjs';const d=await database();console.log((await one(d,"SELECT body FROM rfc13.mail WHERE subject='RFC 13 password reset' ORDER BY id DESC LIMIT 1")).body);d.release()"""],env=env,text=True).strip()
  reset=link.split("?reset=")[1]
  post(volunteer,"reset",token=reset,password=password+"1")
  post(volunteer,"reset",False,token=reset,password=password+"2")
  assert not volunteer.request.get(url+"/api/portal").json().get("me")
  post(volunteer,"login",phone="9000000005",password=password+"1")
  post(admin,"toggle",id=sales[0]["owner"])
  assert not volunteer.request.get(url+"/api/portal").json().get("me")
  csv=("Name,Email,Phone,College,Level,Reports to\nMember,one@example.test,9000000022,Test,L1,"+parent+"\nDuplicate,one@example.test,9000000022,Test,L1,"+parent+"\n").encode()
  for commit in ["no","yes"]:
   r=admin.request.post(url+"/api/import",headers={"Origin":url},multipart={"sheet":{"name":"people.csv","mimeType":"text/csv","buffer":csv},"commit":commit})
   assert r.ok and r.json()[1]["error"] and bool(r.json()[0].get("id"))==(commit=="yes"),r.text()
  member=client()
  post(member,"login",False,phone="9000000022",password="9000000022")
  post(member,"login",login="One@example.test",password="9000000022")
  post(member,"terms",False)
  post(member,"change",False,password="9000000022",next="9000000022")
  post(member,"change",password="9000000022",next=password)
  post(member,"terms")
  post(member,"login",phone="9000000022",password=password)
  print("Registration, approval, login, checkout, check-in, reporting and deactivation passed")
  b.close()
 finally:
  server.terminate()
  server.wait()
