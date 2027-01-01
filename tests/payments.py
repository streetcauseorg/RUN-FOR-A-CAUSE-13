from pg_fixture import postgres
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib,hmac,json,secrets,subprocess,time,urllib.error,urllib.request,uuid
url="http://127.0.0.1:3022"
password=secrets.token_hex(14)
with postgres() as base,TemporaryDirectory() as tmp:
 stub=Path(tmp)/"razorpay.json"
 stub.write_text("{}")
 env=dict(base,RFC_BASE_URL=url,RFC_PAYMENTS="razorpay-test",RAZORPAY_KEY_ID="rzp_test_x",RAZORPAY_KEY_SECRET="s",RAZORPAY_WEBHOOK_SECRET="hook",CRON_SECRET="c"*20,RAZORPAY_STUB=str(stub))
 def node(*args,**k):return subprocess.run(["node",*args],env=env,check=True,capture_output=True,**k).stdout.decode()
 def sql(q):return json.loads(node("tests/support/query.mjs",q))
 assert "SURVIVED" in node("tests/support/connection.mjs",timeout=20)
 node("lib/migrate.mjs") # running migrations again must be harmless
 node("lib/create-account.mjs","9000000000","ADMIN",input=password.encode())
 node("lib/create-account.mjs","9000000007","V0007",input=password.encode())
 server=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3022"],env=dict(env,NODE_OPTIONS="--import "+Path("tests/support/razorpay.mjs").resolve().as_uri()))
 def send(path,body=b"",**headers):
  try:r=urllib.request.urlopen(urllib.request.Request(url+path,data=body,headers=headers),timeout=20)
  except urllib.error.HTTPError as e:r=e
  data=r.read()
  return r.status,json.loads(data) if data else None,r.headers
 def login(phone):
  s,_,h=send("/api/account",json.dumps(dict(action="login",phone=phone,password=password)).encode(),Origin=url,**{"Content-Type":"application/json"})
  assert s==200
  return h["Set-Cookie"].split(";")[0]
 def post(who,action,**f):return send("/api/portal",json.dumps(dict(f,action=action)).encode(),Origin=url,Cookie=who,**{"Content-Type":"application/json"})[:2]
 def hook(event,sign=True,**entities):
  body=json.dumps(dict(event=event,payload={k:dict(entity=v) for k,v in entities.items()})).encode()
  s,b,_=send("/api/webhook",body,**{"x-razorpay-signature":hmac.new(b"hook",body,hashlib.sha256).hexdigest() if sign else "00"*32})
  return s,b and b.get("result")
 def pay(key,amount=20000,**k):return dict(dict(id=key,amount=amount,currency="INR",status="captured",created_at=int(time.time())),**k)
 def back(key,payment,amount=20000):return dict(id=key,payment_id=payment,amount=amount,currency="INR",status="processed")
 try:
  for _ in range(40):
   try:urllib.request.urlopen(url+"/demo");break
   except OSError:time.sleep(.25)
  admin,seller=login("9000000000"),login("9000000007")
  def order(**k):return post(seller,"order",**dict(dict(name="Test Buyer",phone="9222222222",email="b@example.test",type="Pass",value=2,method="QR"),**k))
  def new(**k):
   s,key=order(**k)
   assert s==200,key
   return sql(f"SELECT * FROM rfc13.orders WHERE id='{key}'")[0]
  def row(o):return sql(f"SELECT * FROM rfc13.orders WHERE id='{o['id']}'")[0]
  def credit(o,p):return hook("qr_code.credited",payment=p,qr_code=dict(id=o["remote"]))
  def expire(o,ago=5):sql(f"UPDATE rfc13.orders SET expires={int((time.time()-ago)*1000)},checked=NULL WHERE id='{o['id']}' RETURNING id")
  mails=lambda:sql("SELECT count(*)::int n FROM rfc13.mail")[0]["n"]
  # credited once, forged and failed ignored
  a=new()
  assert hook("qr_code.credited",False,payment=pay("p1"),qr_code=dict(id=a["remote"]))[0]==403
  assert hook("payment.failed",payment=pay("p1",status="failed"))==(200,"ignored") and row(a)["status"]=="Pending"
  with ThreadPoolExecutor(3) as ex:results=sorted(r[1] for r in ex.map(lambda _:credit(a,pay("p1")),range(3)))
  assert results==["duplicate","duplicate","paid"] and mails()==1,results
  link=new(method="Link")
  assert hook("payment_link.paid",payment=pay("p2"),payment_link=dict(id=link["remote"]))==(200,"paid")
  # late payment
  late=new();expire(late)
  assert credit(late,pay("p3"))==(200,"paid") and row(late)["status"]=="Paid"
  # payments needing review, and unrelated ones
  wrong=new()
  assert credit(wrong,pay("p4",10000))==(200,"needs-review") and row(wrong)["status"]=="Pending"
  assert credit(a,pay("p5"))==(200,"needs-review")
  assert credit(wrong,pay("p4b"))==(200,"paid")
  issues=json.loads(urllib.request.urlopen(urllib.request.Request(url+"/api/portal?view=review",headers=dict(Cookie=admin))).read())["rows"]
  assert {i["payment"] for i in issues}=={"p4","p5"}
  assert hook("payment_link.paid",payment=pay("p6"),payment_link=dict(id="plink_other"))==(200,"not-ours")
  # refunds: partial, then full, then before the payment
  token=row(a)["token"]
  assert post(admin,"lookup",code=token)[0]==200
  assert hook("refund.processed",payment=pay("p1"),refund=back("r1","p1",5000))==(200,"stored") and row(a)["status"]=="Paid"
  assert hook("refund.processed",refund=back("r1","p1",5000))[1]=="stored" and row(a)["status"]=="Paid"
  assert hook("refund.processed",refund=back("r2","p1",15000))==(200,"refunded") and row(a)["refunded"]
  assert post(admin,"lookup",code=token)[0]==400
  early=new();before=mails()
  assert hook("refund.processed",refund=back("r3","p7"))==(200,"stored")
  assert credit(early,pay("p7"))==(200,"refunded") and mails()==before
  race=new()
  with ThreadPoolExecutor(2) as ex:
   jobs=[ex.submit(credit,race,pay("p8")),ex.submit(hook,"refund.processed",refund=back("r4","p8"))]
   assert all(j.result()[0]==200 for j in jobs) and row(race)["status"]=="Refunded"
  # missed confirmations
  missed=new();missedlink=new(method="Link");swept=new();gone=new();broken=new()
  replies={f"payments/qr_codes/{missed['remote']}/payments":dict(items=[pay("p9")]),
   f"payment_links/{missedlink['remote']}":dict(payments=[dict(payment_id="p10",status="captured")]),"payments/p10":pay("p10"),
   f"payments/qr_codes/{swept['remote']}/payments":dict(items=[pay("p11",status="refunded",amount_refunded=20000)]),"payments/p11/refunds":dict(items=[back("r5","p11")]),
   f"payments/qr_codes/{gone['remote']}/payments":dict(items=[])}
  stub.write_text(json.dumps(replies))
  assert post(seller,"detail",id=missed["id"])[1]["status"]=="Paid"
  assert post(seller,"detail",id=missedlink["id"])[1]["status"]=="Paid"
  for o in (swept,gone,broken):expire(o,120)
  auth=dict(Authorization="Bearer "+"c"*20)
  assert send("/api/cron")[0]==403 and send("/api/cron",Authorization="Bearer wrong")[0]==403
  assert send("/api/cron",**auth)[1]==dict(checked=2,failed=1,mail=dict(sent=0,failed=0,skipped=0))
  assert row(swept)["status"]=="Refunded" and row(gone)["swept"] and not row(broken)["swept"]
  assert send("/api/cron",**auth)[1]==dict(checked=0,failed=1,mail=dict(sent=0,failed=0,skipped=0))
  # one sale per form, and retry after a provider failure
  key=str(uuid.uuid4())
  with ThreadPoolExecutor(3) as ex:ids={r[1] for r in ex.map(lambda _:order(request=key),range(3))}
  assert len(ids)==1,ids
  assert order(request=key,value=3)[0]==400 and order(request="bad")[0]==400
  key=str(uuid.uuid4())
  assert order(request=key,value=99)[0]==400 and order(request=key)[0]==200
  # a pass from simulated payments is refused outside that mode
  test=new();sql(f"UPDATE rfc13.orders SET provider='sandbox',status='Paid',token='simulated' WHERE id='{test['id']}' RETURNING id")
  assert post(admin,"lookup",code="simulated")[0]==400
  print("Late, duplicate, wrong, refunded, missed, repeated and simulated payments passed")
 finally:
  server.terminate()
  server.wait()
