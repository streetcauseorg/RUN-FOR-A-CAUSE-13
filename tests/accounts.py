from pg_fixture import postgres
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
import subprocess,os,secrets,openpyxl,time
with postgres() as base,TemporaryDirectory() as folder,sync_playwright() as pw:
 env=dict(base,RFC_L2_KIT="https://example.org/kit")
 password=secrets.token_hex(16)
 phone="9000000005"
 subprocess.run(["node","lib/create-account.mjs",phone,"V0005"],env=env,input=password.encode(),check=True)
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3018"],env=env)
 try:
  time.sleep(2)
  b=pw.chromium.launch()
  p=b.new_page()
  p.on("pageerror",lambda e:print(e))
  p.set_default_timeout(6500)
  p.goto("http://127.0.0.1:3018")
  def click(text):p.get_by_text(text,exact=True).first.click()
  def login(secret):
   p.select_option('[name=level]','L2')
   p.fill('[name=login]',phone)
   p.fill('[name=password]',secret)
   click("Sign in")
   p.wait_for_selector("nav")
  login(password)
  click("Resources")
  click("L2 Kit")
  p.wait_for_selector("a[href='https://example.org/kit']")
  click("Change Password")
  for field in ["password","next","confirm"]:p.fill("[name="+field+"]",password if field=="password" else password+"2")
  p.locator("form button").click()
  p.get_by_text("Password updated.",exact=False).wait_for()
  p.reload()
  p.wait_for_selector("nav")
  assert not p.locator(".demo select").count()
  click("Logout")
  p.wait_for_selector("[name=login]")
  assert not p.request.get("http://127.0.0.1:3018/api/account").json()["role"]
  login(password+"2")
  click("Logout")
  p.wait_for_selector("[name=login]")
  p.goto("http://127.0.0.1:3018/demo")
  p.select_option(".demo select","V0001")
  click("Reports")
  for i,(sheets,columns,units) in enumerate([(2,39,890),(5,28,351),(5,28,539),(1,29,None)]):
   with p.expect_download() as dl:p.get_by_text("Excel",exact=True).nth(i).click()
   path=Path(folder)/"report.xlsx"
   dl.value.save_as(path)
   book=openpyxl.load_workbook(path,read_only=True)
   print(book.sheetnames,book.worksheets[int(sheets>1)].max_column)
   assert len(book.sheetnames)==sheets and book.worksheets[int(sheets>1)].max_column==columns
   if units:assert book["Summary"]["B5"].value==units
   book.close()
  b.close()
 finally:
  server.terminate()
  server.wait()
