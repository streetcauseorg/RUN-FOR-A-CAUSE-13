import nodemailer from "nodemailer"
import {database,all,one,run} from "./db.mjs"
import {check} from "./portal.mjs"
import {problem} from "./guard.mjs"

// One account, or up to five: SMTP_USER and SMTP_PASS, then SMTP_USER_2 and SMTP_PASS_2, and so on.
// Google shows App passwords with spaces, which are not part of the password.
const senders=(env=process.env)=>["","_2","_3","_4","_5"].map(n=>({user:env["SMTP_USER"+n]?.trim(),pass:env["SMTP_PASS"+n]?.replace(/\s/g,"")})).filter(s=>s.user&&s.pass)
export const mailReady=()=>!!(process.env.SMTP_HOST&&process.env.RFC_BASE_URL&&senders().length)
const maxTries=5,rest=3600000
// Accounts that refused the sign-in or reached their daily limit are left alone for an hour.
const resting=new Map()
const accountProblem=e=>e.code==="EAUTH"||/\b5\.4\.5\b/.test(e.response||"")
function open(){
 const list=senders(),start=Math.floor(Math.random()*list.length),lines=new Map()
 const line=({user,pass})=>{
  if(!lines.has(user))lines.set(user,nodemailer.createTransport({host:process.env.SMTP_HOST,port:465,secure:true,pool:true,maxConnections:1,auth:{user,pass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000}))
  return lines.get(user)
 }
 return {
  async send(mail){
   for(const s of [...list.slice(start),...list.slice(0,start)]){
    if(resting.get(s.user)>Date.now())continue
    try{return await line(s).sendMail({from:{name:process.env.SMTP_FROM_NAME||"Street Cause",address:s.user},...mail})}catch(e){
     if(!accountProblem(e))throw e
     resting.set(s.user,Date.now()+rest)
     console.error("Email account refused, number",list.indexOf(s)+1,e.responseCode||"")
    }
   }
   throw Object.assign(Error("No email account can send right now. Check the SMTP settings or wait for the daily limit."),{code:"NO_ACCOUNT"})
  },
  close(){for(const l of lines.values())l.close()}
 }
}
async function deliver(d,mailer,mail){
 const finish=(state,more={})=>run(d,"UPDATE rfc13.mail SET state=$1,sent=$2,error=$3,due=$4,tries=tries-$7 WHERE id=$5 AND state='Sending' AND started=$6",state,more.sent??null,more.error??null,more.due??0,mail.id,mail.started,more.back??0)
 // A sale refunded while its email waited must not send a pass.
 if(mail.order_id&&!await one(d,"SELECT 1 FROM rfc13.orders WHERE id=$1 AND status='Paid'",mail.order_id)){await finish("Skipped");return "skipped"}
 try{
  await mailer.send({to:mail.email,subject:mail.subject,text:mail.body})
 }catch(e){
  const error=String(e.message||e).slice(0,300)
  // Not this email's fault, so it does not use up a try.
  if(e.code==="NO_ACCOUNT"){
   await problem("Email accounts refused",e.code)
   await finish("Queued",{error,due:Date.now()+rest,back:1})
   return "stopped"
  }
  const last=mail.tries>=maxTries
  console.error("Email failed",mail.id,e.code||"",e.responseCode||"")
  // Waits 1, 4, 16 and then 64 minutes between tries.
  if(last)await problem("Email could not be sent",e.responseCode||e.code)
  await finish(last?"Failed":"Queued",{error,due:last?0:Date.now()+60000*4**(mail.tries-1)})
  return "failed"
 }
 await finish("Sent",{sent:Date.now()})
 return "sent"
}
// Sends what is due, passes and receipts first. Several copies can run at once without sending twice.
export async function sendDue(d,limit=100,seconds=40){
 const result={sent:0,failed:0,skipped:0}
 if(!mailReady())return result
 const until=Date.now()+seconds*1000
 // A server that stopped halfway leaves an email marked as sending.
 await run(d,"UPDATE rfc13.mail SET state='Queued' WHERE state='Sending' AND (started IS NULL OR started<$1)",Date.now()-600000)
 let mailer
 try{
  for(let n=0;n<limit&&Date.now()<until;n++){
   const now=Date.now()
   const mail=await one(d,`UPDATE rfc13.mail SET state='Sending',started=$1,tries=tries+1 WHERE id=(
    SELECT id FROM rfc13.mail WHERE state='Queued' AND due<=$1 ORDER BY priority,id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`,now)
   if(!mail)break
   mailer??=open()
   const outcome=await deliver(d,mailer,mail)
   if(outcome==="stopped"){result.failed++;break}
   result[outcome]++
  }
 }finally{mailer?.close()}
 return result
}
// Runs after a reply has gone out, so nobody waits for the mail server.
export async function sendSoon(limit=5){
 if(!mailReady())return
 let d
 try{d=await database();await sendDue(d,limit,20)}catch(e){console.error("Email delivery stopped",e.code||e.message)}finally{d?.release()}
}
export async function sendNow(d,id){
 check(mailReady(),"Email is not set up yet. Add the SMTP settings and the public address first.")
 const mail=await one(d,"UPDATE rfc13.mail SET state='Sending',started=$1,tries=1 WHERE id=$2 AND state IN ('Queued','Failed') RETURNING *",Date.now(),id)
 check(mail,"This email was already sent.")
 const mailer=open()
 try{check(!["failed","stopped"].includes(await deliver(d,mailer,mail)),"Delivery failed. It will be tried again automatically.")}finally{mailer.close()}
 return "Sent"
}
export async function retryFailed(d){
 return (await run(d,"UPDATE rfc13.mail SET state='Queued',tries=0,due=0 WHERE state='Failed'"))+" failed emails will be sent again."
}
export async function listMail(d,b){
 const state=["Queued","Sending","Sent","Failed","Skipped"].includes(b.state)?b.state:"",search=String(b.search||"").trim().toLowerCase().slice(0,200),page=Math.max(0,Math.min(100000,Math.floor(Number(b.page))||0))
 const rows=await all(d,`SELECT id,email,subject,state,tries,error,created,sent,due FROM rfc13.mail
  WHERE ($1='' OR state=$1) AND ($2='' OR strpos(lower(email||' '||subject),$2)>0) ORDER BY id DESC LIMIT 51 OFFSET $3`,state,search,page*50)
 const counts=Object.fromEntries((await all(d,"SELECT state,count(*)::int AS n FROM rfc13.mail GROUP BY state")).map(r=>[r.state,r.n]))
 return {ready:mailReady(),counts,more:rows.length>50,rows:rows.slice(0,50)}
}
