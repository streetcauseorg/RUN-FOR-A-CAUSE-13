from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch()
 for width in (390,1440):
  p=b.new_page(viewport=dict(width=width,height=900))
  p.set_default_timeout(3500)
  p.on('pageerror',lambda e:print(e))
  p.goto('http://127.0.0.1:3014/demo',wait_until='networkidle')
  def check():
   print(width,p.locator('h1').inner_text(),p.evaluate('document.documentElement.scrollWidth'))
  def nav(label):
   if width<896:p.locator('.menu-button').click()
   p.locator('nav').get_by_text(label,exact=True).click()
  check()
  p.screenshot(path='preview.png')
  assert p.locator('.bib strong').inner_text()=='116'
  p.locator('.dash button').click()
  check()
  p.locator('form select').first.select_option('Donation')
  p.locator('input[type=number]').fill('300')
  p.locator('select[name=method]').select_option('Link')
  p.locator('form button').click()
  check()
  nav('Dashboard')
  assert p.locator('.bib strong').inner_text()=='116'
  p.get_by_text('Sample Buyer',exact=True).first.click()
  p.get_by_text('Simulate buyer payment').click()
  nav('Dashboard')
  assert p.locator('.bib strong').inner_text()=='119'
  p.locator('main').get_by_text('Volunteer 007').first.click()
  assert p.locator('.bib strong').inner_text()=='86'
  p.locator('.demo select').select_option('V0001')
  assert p.locator('.bib strong').inner_text()=='893'
  assert '2 waiting for approval' in p.locator('main').inner_text()
  for role,sections in [('V0001',3),('V0002',3),('V0003',2)]:
   p.locator('.demo select').select_option(role)
   nav('Leaderboard')
   assert p.locator('main ol').count()==sections
   assert p.evaluate('document.documentElement.scrollWidth')<=width
   p.locator('main ol a').first.click()
   assert p.locator('h1').inner_text()=='My Team'
  p.locator('.demo select').select_option('V0007')
  assert 'Leaderboard' not in p.locator('nav').text_content()
  assert 'My Team' not in p.locator('nav').text_content()
  nav('New Sale')
  p.locator('input[type=number]').fill('2')
  p.locator('form button').click()
  assert 'QR' in p.locator('main').inner_text()
  p.get_by_text('Simulate buyer payment').click()
  nav('Dashboard')
  assert p.locator('.bib strong').inner_text()=='88'
  nav('My ID Card')
  p.wait_for_function("document.querySelector('.card-image').naturalWidth > 0")
  with p.expect_download():p.get_by_text('Download ID card').click()
  nav('Resources')
  assert p.locator('.resource-grid button').count()==4
  nav('Reports')
  with p.expect_download():p.get_by_text('Download CSV').first.click()
  p.get_by_text('Open',exact=True).first.click()
  assert p.locator('main tr').count()>1
  nav('Change Password')
  assert 'Sign in to change' in p.locator('main').inner_text()
  nav('Logout')
  p.get_by_text('Start a new demo').click()
  assert p.locator('nav li').count()==10
  print('OK')


