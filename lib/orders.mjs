import {random} from "./accounts.mjs"
import {check,contact,transaction,all,one,run,queue,log} from "./portal.mjs"
import {paymentMode,testProviders,viaRazorpay,createPayment,paymentsFor} from "./razorpay.mjs"
import {problem} from "./guard.mjs"
import {saleUnits} from "../app/sales.mjs"

export async function order(d,m,b){
 check(m.level!=="Admin")
 const {name,phone,email}=contact(b)
 check(["Pass","Donation"].includes(b.type)&&["QR","Link"].includes(b.method),"Choose a product and payment method.")
 const units=saleUnits(b.type,Number(b.value))
 check(units<=10000,"Maximum 10,000 units per order.")
 const provider=paymentMode()
 check(provider!=="disabled","Payments are not switched on yet.")
 const request=b.request||null
 check(request===null||typeof request==="string"&&/^[0-9a-f-]{36}$/.test(request),"Reload the page and try again.")
 const number=(await one(d,"SELECT nextval($1::regclass) AS next",b.type==="Pass"?"rfc13.pass_number":"rfc13.donation_number")).next
 const id="RFC13-"+(b.type==="Pass"?"P":"D")+"-"+String(number).padStart(5,"0")
 const qr=b.method==="QR",created=Date.now(),expires=created+(qr?1200:172800)*1000
 // The form sends one ID per sale, so a double tap or retry returns the first sale.
 const added=await run(d,"INSERT INTO rfc13.orders(id,owner,name,phone,email,type,units,method,status,created,expires,provider,request) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(owner,request) DO NOTHING",id,m.id,name,phone,email,b.type,units,b.method,"Pending",created,expires,provider,request)
 if(!added){
  const first=await one(d,"SELECT * FROM rfc13.orders WHERE owner=$1 AND request=$2",m.id,request)
  check(first&&first.name===name&&first.phone===phone&&first.email===email&&first.type===b.type&&first.units===units&&first.method===b.method,"This sale was already started with other details. Check My Sales.")
  return first.id
 }
 if(provider==="sandbox"){
  const key=random()
  await run(d,"UPDATE rfc13.orders SET remote=$1,url=$2 WHERE id=$3",key,"/checkout?code="+key,id)
 }else{
  try{
   const {remote,url}=await createPayment({id,type:b.type,units,method:b.method,expires})
   await run(d,"UPDATE rfc13.orders SET remote=$1,url=$2 WHERE id=$3",remote,url,id)
  }catch(e){
   console.error("Payment setup failed",id,e.message)
   // Clearing the request lets the volunteer try again from the same form.
   await run(d,"UPDATE rfc13.orders SET status='Failed',request=NULL WHERE id=$1",id)
   await problem("Payment could not be started",e.message)
   throw Error("The payment could not be started. Try again in a minute, and tell the Admin if it keeps happening.")
  }
 }
 await log(d,m.id,"Order created",id)
 return id
}
const queueDocument=(d,o)=>queue(d,o.email,"RFC 13 "+(o.type==="Pass"?"group pass":"receipt"),"Your document: "+(process.env.RFC_BASE_URL||"http://127.0.0.1:3014")+"/checkout?ticket="+o.token,{priority:1,order:o.id})
export async function resend(d,m,id){
 return await transaction(d,async()=>{
  const o=await one(d,"SELECT * FROM rfc13.orders WHERE id=$1 FOR UPDATE",String(id)),now=Date.now()
  check(o&&(o.owner===m.id||m.level==="Admin"))
  check(o.status==="Paid","Only a paid sale has a pass or receipt to send.")
  check(!o.resent||o.resent<now-60000,"This was sent less than a minute ago. Please wait a little.")
  await run(d,"UPDATE rfc13.orders SET resent=$1 WHERE id=$2",now,o.id)
  await queueDocument(d,o)
  await log(d,m.id,"Resend asked",o.id)
  return (o.type==="Pass"?"Pass":"Receipt")+" will be sent to "+o.email
 })
}
// One payment is handled at a time, so a refund and its payment cannot miss each other.
const lock=(d,payment)=>d.query("SELECT pg_advisory_xact_lock(hashtext($1))",[payment])
async function applyRefund(d,payment){
 const row=await one(d,`UPDATE rfc13.orders SET status='Refunded',refunded=$2 WHERE payment=$1 AND status='Paid'
  AND units*10000<=(SELECT coalesce(sum(amount),0) FROM rfc13.refunds WHERE payment=$1) RETURNING id,provider`,payment,Date.now())
 if(row)await log(d,row.provider,"Full refund",row.id)
 return !!row
}
// Credits a confirmed payment once. Safe to repeat. Expiry does not matter here: the buyer has paid.
export async function settle(d,remote,provider,payment,amount,when){
 return await transaction(d,async()=>{
  await lock(d,payment)
  const row=await one(d,"SELECT * FROM rfc13.orders WHERE remote=$1 AND provider=$2 FOR UPDATE",remote,provider)
  if(!row)return "not-ours"
  if(row.payment===payment)return "duplicate"
  const reason=row.payment?"Second payment on this sale":row.units*10000!==amount?"Amount does not match the sale":""
  if(reason){
   if(await run(d,"INSERT INTO rfc13.payment_issues(payment,order_id,amount,reason,created) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",payment,row.id,amount,reason,Date.now())){
    await log(d,provider,"Payment needs review",row.id)
    await problem("Payment needs review",row.id,d)
   }
   return "needs-review"
  }
  const token=random()
  await run(d,"UPDATE rfc13.orders SET status='Paid',paid=$1,payment=$2,token=$3 WHERE id=$4",when,payment,token,row.id)
  await log(d,provider,"Payment confirmed",row.id)
  if(await applyRefund(d,payment))return "refunded"
  await queueDocument(d,{...row,token})
  return "paid"
 })
}
// Every refund is stored, even one that arrives before its payment. A full refund cancels the sale.
export async function refund(d,r){
 return await transaction(d,async()=>{
  await lock(d,r.payment_id)
  await run(d,"INSERT INTO rfc13.refunds(id,payment,amount,created) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",r.id,r.payment_id,r.amount,Date.now())
  return await applyRefund(d,r.payment_id)?"refunded":"stored"
 })
}
// Asks Razorpay about one sale, in case a confirmation never arrived.
async function reconcile(d,o){
 for(const p of await paymentsFor(o)){
  for(const r of p.refunds)await refund(d,{id:r.id,payment_id:p.id,amount:r.amount})
  await settle(d,o.remote,o.provider,p.id,p.amount,p.created_at*1000)
 }
}
export async function recheck(d,o){
 if(o.status!=="Pending"||!o.remote||!viaRazorpay(o.provider)||paymentMode()!==o.provider)return o
 const now=Date.now()
 if(!await run(d,"UPDATE rfc13.orders SET checked=$1 WHERE id=$2 AND (checked IS NULL OR checked<$3)",now,o.id,now-10000))return o
 try{await reconcile(d,o)}catch(e){console.error("Payment check failed",o.id,e.message);return o}
 return await one(d,"SELECT * FROM rfc13.orders WHERE id=$1",o.id)
}
// Run on a schedule: one last check of each sale a minute after it expires.
export async function sweep(d){
 const provider=paymentMode(),result={checked:0,failed:0}
 if(!viaRazorpay(provider))return result
 const now=Date.now()
 const list=await all(d,"SELECT * FROM rfc13.orders WHERE status='Pending' AND swept IS NULL AND remote IS NOT NULL AND provider=$1 AND expires<$2 ORDER BY checked NULLS FIRST,expires LIMIT 10",provider,now-60000)
 for(const o of list){
  await run(d,"UPDATE rfc13.orders SET checked=$1 WHERE id=$2",now,o.id)
  try{
   await reconcile(d,o)
   await run(d,"UPDATE rfc13.orders SET swept=$1 WHERE id=$2",Date.now(),o.id)
   result.checked++
  }catch(e){console.error("Final payment check failed",o.id,e.message);result.failed++}
 }
 return result
}
export async function gate(d,m,b){
 check(m.scanner||m.level==="Admin")
 return await transaction(d,async()=>{
  const token=String(b.code).split("ticket=").pop().trim()
  const row=await one(d,"SELECT id,name,units,used FROM rfc13.orders WHERE token=$1 AND status='Paid' AND type='Pass' AND (provider=$2 OR provider<>ALL($3)) FOR UPDATE",token,paymentMode(),testProviders)
  check(row,"No valid paid pass found.")
  if(b.action==="admit"){
   const n=Number(b.count)
   check(Number.isInteger(n)&&n>0&&n<=row.units-row.used,"Check the remaining places.")
   await run(d,"UPDATE rfc13.orders SET used=used+$1 WHERE id=$2",n,row.id)
   row.used+=n
   await log(d,m.id,"Admitted "+n,row.id)
  }
  return row
 })
}
