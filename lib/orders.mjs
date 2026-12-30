import {random} from "./accounts.mjs"
import {check,contact,transaction,one,run,queue,log} from "./portal.mjs"
import {saleUnits} from "../app/sales.mjs"

export async function order(d,m,b){
 check(m.level!=="Admin")
 const {name,phone,email}=contact(b)
 check(["Pass","Donation"].includes(b.type)&&["QR","Link"].includes(b.method),"Choose a product and payment method.")
 const units=saleUnits(b.type,Number(b.value))
 check(units<=10000,"Maximum 10,000 units per order.")
 const provider=process.env.RFC_PAYMENTS
 check(["sandbox","razorpay-test"].includes(provider),"Payments are disabled. Configure a test provider first.")
 const id="RFC13-"+(b.type==="Pass"?"P":"D")+"-"+random().slice(0,20)
 const qr=b.method==="QR",created=Date.now(),expires=created+(qr?1200:172800)*1000
 await run(d,"INSERT INTO rfc13.orders(id,owner,name,phone,email,type,units,method,status,created,expires,provider) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",id,m.id,name,phone,email,b.type,units,b.method,"Pending",created,expires,provider)
 if(provider==="sandbox"){
  const key=random()
  await run(d,"UPDATE rfc13.orders SET remote=$1,url=$2 WHERE id=$3",key,"/checkout?code="+key,id)
 }else{
  try{
   const key=process.env.RAZORPAY_KEY_ID,secret=process.env.RAZORPAY_KEY_SECRET
   check(key?.startsWith("rzp_test_")&&secret&&process.env.RAZORPAY_WEBHOOK_SECRET)
   const amount=units*10000
   const data=qr?{type:"upi_qr",name:"RFC 13",usage:"single_use",fixed_amount:true,payment_amount:amount,close_by:Math.floor(expires/1000)}:{amount,currency:"INR",reference_id:id,description:"RFC 13 "+b.type,expire_by:Math.floor(expires/1000),accept_partial:false}
   const res=await fetch("https://api.razorpay.com/v1/"+(qr?"payments/qr_codes":"payment_links"),{method:"POST",headers:{authorization:"Basic "+Buffer.from(key+":"+secret).toString("base64"),"content-type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)})
   const result=await res.json()
   const url=qr?result.image_url:result.short_url
   check(res.ok&&result.id&&url?.startsWith("https://"))
   await run(d,"UPDATE rfc13.orders SET remote=$1,url=$2 WHERE id=$3",result.id,url,id)
  }catch{
   await run(d,"UPDATE rfc13.orders SET status='Failed' WHERE id=$1",id)
   throw Error("Payment setup failed. Check the test provider configuration.")
  }
 }
 await log(d,m.id,"Order created",id)
 return id
}
export async function settle(d,remote,provider,payment,amount,when){
 return await transaction(d,async()=>{
  const row=await one(d,"SELECT * FROM rfc13.orders WHERE remote=$1 AND provider=$2 FOR UPDATE",remote,provider)
  check(row&&row.units*10000===amount,"Payment amount mismatch.")
  if(row.status==="Paid"||row.status==="Refunded")return row.id
  check(row.status==="Pending"&&when<=row.expires,"Order expired or closed.")
  const token=random()
  await run(d,"UPDATE rfc13.orders SET status='Paid',paid=$1,payment=$2,token=$3 WHERE id=$4",when,payment,token,row.id)
  await queue(d,row.email,"RFC 13 "+(row.type==="Pass"?"group pass":"receipt"),"Your document: "+(process.env.RFC_BASE_URL||"http://127.0.0.1:3014")+"/checkout?ticket="+token)
  await log(d,provider,"Payment confirmed",row.id)
  return row.id
 })
}
export async function refund(d,payment,amount){
 return await transaction(d,async()=>{
  const row=await one(d,"SELECT * FROM rfc13.orders WHERE provider='razorpay-test' AND payment=$1 FOR UPDATE",payment)
  if(!row||row.status!=="Paid"||row.units*10000!==amount)return
  await run(d,"UPDATE rfc13.orders SET status='Refunded' WHERE id=$1",row.id)
  await log(d,"razorpay-test","Full refund",row.id)
 })
}
export async function gate(d,m,b){
 check(m.scanner||m.level==="Admin")
 return await transaction(d,async()=>{
  const token=String(b.code).split("ticket=").pop().trim()
  const row=await one(d,"SELECT id,name,units,used FROM rfc13.orders WHERE token=$1 AND status='Paid' AND type='Pass' FOR UPDATE",token)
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
