from playwright.sync_api import sync_playwright
import subprocess,time,os
env={k:v for k,v in os.environ.items() if k not in ('POSTGRES_URL','DATABASE_URL')}
server=subprocess.Popen(['node','node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3025'],env=env)
try:
 time.sleep(2)
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  page=b.new_page(viewport=dict(width=390,height=844))
  page.set_default_timeout(10000)
  page.goto('http://127.0.0.1:3025')
  page.get_by_text('Service reference: DB_URL_MISSING').wait_for()
  page.get_by_text('Try again').click()
  assert not page.locator('a[href="/demo"]').count();page.goto(page.url.split('/',3)[0]+'//'+page.url.split('/',3)[2]+'/demo')
  page.locator('.bib strong').wait_for()
  print("No-database fallback, retry and demo passed")
  b.close()
finally:
 server.terminate()
 server.wait()
