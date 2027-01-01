import {NextRequest} from "next/server"
import {forgot,reset,adminReset} from "../../../lib/recovery.mjs"
import {database,random,provision} from "../../../lib/accounts.mjs"
import {one,run,log,identity,check,register,decide,snapshot,settings,transaction} from "../../../lib/portal.mjs"
import {order,gate,settle,recheck} from "../../../lib/orders.mjs"
import {paymentMode} from "../../../lib/razorpay.mjs"
import nodemailer from "nodemailer"

async function view(d,m,b){
 if(b.ticket){
  const row=await one(d,"SELECT o.id,o.name,o.units,o.type,o.status,o.paid,o.used,m.name AS volunteer FROM rfc13.orders o JOIN rfc13.members m ON m.id=o.owner WHERE o.token=$1 AND o.status='Paid'",b.ticket)
  check(row,"Document unavailable.")
  const config=await settings(d)
  return {...row,event:config.event||"2027-02-28",venue:config.venue||"To be confirmed"}
 }
 if(b.code){
  check(paymentMode()==="sandbox")
  const r=await one(d,"SELECT id,units,type,status,token,expires FROM rfc13.orders WHERE remote=$1 AND provider='sandbox'",b.code)
  check(r,"Checkout unavailable.")
  if(r.status==="Pending"&&Date.now()>=r.expires)r.status="Expired"
  return r
 }
 return await snapshot(d,m)
}
async function perform(d,m,b,local){
 if(b.action==="setup"){
  check(local&&typeof b.password==="string"&&typeof b.phone==="string"&&!await one(d,"SELECT 1 FROM rfc13.users WHERE volunteer='ADMIN'"))
  check(typeof b.email==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email),"Enter a valid administrator email.")
  await provision(b.phone,"ADMIN",b.password,b.email.toLowerCase())
  return "Administrator created. Sign in with your phone."
 }
 if(b.action==="forgot")return await forgot(d,b.phone)
 if(b.action==="reset")return reset(d,b)
 if(b.action==="register")return register(d,null,b)
 if(b.action==="simulate"){
  const r=await view(d,null,{code:b.code})
  check(r.status==="Pending")
  await settle(d,b.code,"sandbox","test_"+random(),r.units*10000,Date.now())
  return await view(d,null,{code:b.code})
 }
 check(m,"Sign in again.")
 check(!m.mustChange,"Choose a new password first.")
 if(b.action==="terms"){
  await run(d,"UPDATE rfc13.members SET terms=$1 WHERE id=$2",Date.now(),m.id)
  return "Terms accepted"
 }
 check(m.terms)
 if(b.action==="order")return order(d,m,b)
 if(b.action==="decide")return await decide(d,m,b)
 if(["lookup","admit"].includes(b.action))return await gate(d,m,b)
 if(b.action==="detail"){
  const r=await one(d,"SELECT * FROM rfc13.orders WHERE id=$1",b.id)
  check(r&&(r.owner===m.id||m.level==="Admin"))
  return await recheck(d,r)
 }
 check(m.level==="Admin")
 if(b.action==="add")return register(d,m,b)
 if(b.action==="resetPassword")return await adminReset(d,m,b.id)
 if(b.action==="settings"){
  const first=String(b.first_password||"").trim()
  check(!first||first.length>=8&&first.length<=200,"Use 8 to 200 characters for the first-time password.")
  return await transaction(d,async()=>{
   for(const key of ["event","venue","terms","about","privacy","refunds","contact","first_password","L1_KIT","L2_KIT","DONOR_KIT","SC_MAIN_DECK","OPEN_LIBRARIES"]){
    const v=String(b[key]||"").trim()
    check(v.length<=5000&&(key!==key.toUpperCase()||!v||/^https:\/\//.test(v)),"Use HTTPS for resources and keep text under 5000 characters.")
    await run(d,"INSERT INTO rfc13.settings VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",key,v)
   }
   await log(d,m.id,"Updated","Event and resources")
   return "Settings saved"
  })
 }
 if(b.action==="toggle"||b.action==="scanner"){
  return await transaction(d,async()=>{
   check(await one(d,"SELECT id FROM rfc13.members WHERE id=$1 AND level!='Admin'",b.id))
   if(b.action==="toggle"){
    await run(d,"UPDATE rfc13.members SET active=1-active WHERE id=$1",b.id)
    await run(d,"DELETE FROM rfc13.sessions WHERE phone IN (SELECT phone FROM rfc13.users WHERE volunteer=$1)",b.id)
   }else await run(d,"UPDATE rfc13.members SET scanner=1-scanner WHERE id=$1",b.id)
   await log(d,m.id,b.action,b.id)
   return "Volunteer updated"
  })
 }
 if(b.action==="send"){
  const {SMTP_HOST,SMTP_USER,SMTP_PASS}=process.env
  check(SMTP_HOST&&SMTP_USER&&SMTP_PASS&&process.env.RFC_BASE_URL,"Configure SMTP and a public base URL first.")
  const mail=await one(d,"UPDATE rfc13.mail SET state='Sending' WHERE id=$1 AND state IN ('Queued','Failed') RETURNING *",b.id)
  check(mail)
  try{
   await nodemailer.createTransport({host:SMTP_HOST,port:465,secure:true,auth:{user:SMTP_USER,pass:SMTP_PASS}}).sendMail({from:SMTP_USER,to:mail.email,subject:mail.subject,text:mail.body})
   await run(d,"UPDATE rfc13.mail SET state='Sent' WHERE id=$1",b.id)
   return "Sent"
  }catch{await run(d,"UPDATE rfc13.mail SET state='Failed' WHERE id=$1",b.id);throw Error("Delivery failed.")}
 }
 throw Error("Unknown action.")
}
async function handle(req:NextRequest){
 let db
 try{
  db=await database()
  const m=await identity(db,req.cookies.get("rfc_session")?.value||"")
  const local=!process.env.VERCEL&&process.env.RFC_SETUP==="local"&&req.headers.get("host")==="127.0.0.1:3014"&&!req.headers.get("forwarded")&&!req.headers.get("x-real-ip")
  let result
  if(req.method==="GET"){
   result=await view(db,m,Object.fromEntries(req.nextUrl.searchParams))
   if(local&&!m&&!await one(db,"SELECT 1 FROM rfc13.users WHERE volunteer='ADMIN'"))result.setup=true
  }
  else{
   const origin=req.headers.get("origin")
   check(origin&&new URL(origin).host===req.headers.get("host")&&req.headers.get("content-type")==="application/json")
   result=await perform(db,m,await req.json(),local)
  }
  return Response.json(result,{headers:{"Cache-Control":"no-store"}})
 }catch(e){
  if(!db || req.method==="GET"&&!req.nextUrl.search || e?.code){
   const code=!(process.env.DATABASE_URL||process.env.POSTGRES_URL)?"DB_URL_MISSING":
    ["42P01","3F000"].includes(e?.code)?"DB_SCHEMA_MISSING":
    e?.code==="28P01"?"DB_AUTH_FAILED":e?.code==="42501"?"DB_PERMISSION_DENIED":"DB_UNAVAILABLE"
   console.error("Portal startup or query failed",code,e?.code||"")
   return Response.json({error:"Volunteer services are temporarily unavailable.",code},{status:503,headers:{"Cache-Control":"no-store"}})
  }
  return Response.json({error:e instanceof Error&&e.constructor===Error&&!e.message.includes("SQL")&&!e.message.includes("constraint")?e.message:"Please check your details."},{status:400})
 }finally{db?.release()}
}
export const GET=handle,POST=handle
