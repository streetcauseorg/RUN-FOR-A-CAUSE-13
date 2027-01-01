from pg_fixture import postgres
from playwright.sync_api import sync_playwright
import secrets,subprocess,time,urllib.request
url="http://127.0.0.1:3023"
old,new=(secrets.token_hex(8) for _ in range(2))
common="9000000007" # first-time password is the mobile number
mail="seven@example.test"
with postgres() as base,sync_playwright() as pw:
 env=dict(base,RFC_PAYMENTS="sandbox",RFC_BASE_URL=url)
 for phone,key in [("9000000000","ADMIN"),("9000000005","V0005"),("9000000007","V0007")]:
  subprocess.run(["node","lib/create-account.mjs",phone,key],env=env,input=old.encode(),check=True,capture_output=True)
 subprocess.run(["node","tests/support/query.mjs",f"UPDATE rfc13.members SET email='{mail}' WHERE id='V0007' RETURNING id"],env=env,check=True,capture_output=True)
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3023"],env=env)
 try:
  for _ in range(40):
   try:urllib.request.urlopen(url+"/demo");break
   except OSError:time.sleep(.25)
  b=pw.chromium.launch()
  def client():
   p=b.new_context(viewport=dict(width=390,height=844)).new_page()
   p.set_default_timeout(6000)
   p.on("pageerror",lambda e:print("browser error",e))
   p.goto(url)
   return p
  def login(p,phone,secret):
   p.select_option("[name=level]","Admin" if phone=="9000000000" else "L1")
   p.fill("[name=login]",phone)
   p.fill("[name=password]",secret)
   p.get_by_role("button",name="Sign in").click()
  def nav(p,label):
   p.locator(".menu-button").click()
   p.locator("nav").get_by_text(label,exact=True).click()
  def post(p,action,**f):return p.request.post(url+"/api/"+("account" if action=="login" else "portal"),data=dict(f,action=action),headers={"Origin":url})
  volunteer=client();login(volunteer,"9000000007",old);volunteer.wait_for_selector("nav")
  assert post(volunteer,"resetPassword",id="V0005").status==400
  admin=client();login(admin,"9000000000",old);admin.wait_for_selector("nav")
  assert "email" in post(admin,"resetPassword",id="V0005").json()["error"]
  assert post(admin,"resetPassword",id="ADMIN").status==400 and post(admin,"resetPassword",id="V9999").status==400
  # a locked-out volunteer must be able to sign in straight after a reset
  stranger=b.new_context().new_page()
  for _ in range(7):post(stranger,"login",phone="9000000007",password="wrong-password")
  nav(admin,"Volunteers")
  admin.fill("[type=search]","V0007")
  admin.get_by_text("1 volunteers",exact=True).wait_for()
  assert admin.get_by_text("Reset password",exact=True).count()==1
  admin.once("dialog",lambda d:d.accept())
  admin.get_by_text("Reset password",exact=True).click()
  admin.get_by_text("Password reset for V0007").wait_for()
  for page in (volunteer,stranger):
   snap=page.request.get(url+"/api/portal").json()
   assert not snap.get("me")
  page=client()
  page.get_by_text("Forgot password").click()
  page.get_by_text("Contact the Admin",exact=False).wait_for()
  page.get_by_text("Back to login").click()
  assert post(stranger,"login",login="9000000007",password=common).status==401 # a phone number alone is not enough
  login(page,mail.upper(),common)
  page.get_by_role("heading",name="Reset password").wait_for()
  assert not page.locator("nav").count()
  sale=dict(name="Test Buyer",phone="9222222222",email="b@example.test",type="Pass",value=1,method="QR")
  assert post(page,"order",**sale).status==400 and post(page,"terms").status==400
  assert page.request.get(url+"/api/export?kind=All").status==403 and page.request.get(url+"/api/resource?key=L1_KIT").status==401
  snap=page.request.get(url+"/api/portal").json()
  assert "orders" not in snap and "people" not in snap
  def change(value):
   for key,v in dict(password=common,next=value,confirm=value).items():page.fill(f"[name={key}]",v)
   page.get_by_text("Save new password").click()
  change(common)
  page.get_by_text("Choose a different password.").wait_for()
  change(new)
  page.wait_for_selector("nav")
  assert post(page,"order",**sale).ok
  assert post(stranger,"login",login=mail,password=common).status==401
  assert post(stranger,"login",phone="9000000007",password=new).ok
  nav(admin,"Audit log")
  admin.get_by_text("Password reset · V0007").first.wait_for()
  print("Admin reset, first-time password and forced change passed")
  b.close()
 finally:
  server.terminate()
  server.wait()
