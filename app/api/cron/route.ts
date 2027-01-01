import {database,hash} from "../../../lib/accounts.mjs"
import {sweep} from "../../../lib/orders.mjs"
import {sendDue} from "../../../lib/mail.mjs"
import {heartbeat,tidy,alertAdmin} from "../../../lib/watch.mjs"
import {problem} from "../../../lib/guard.mjs"
import {timingSafeEqual} from "node:crypto"
// Called every minute by an outside scheduler with "Authorization: Bearer CRON_SECRET".
export const maxDuration=60
export async function POST(req:Request){
 const secret=process.env.CRON_SECRET
 if(!secret||secret.length<16||!timingSafeEqual(Buffer.from(hash(req.headers.get("authorization")||"")),Buffer.from(hash("Bearer "+secret))))return new Response(null,{status:403})
 let d
 try{
  d=await database()
  await heartbeat(d)
  const payments=await sweep(d)
  await alertAdmin(d)
  await tidy(d)
  return Response.json({...payments,mail:await sendDue(d,100,30)},{headers:{"Cache-Control":"no-store"}})
 }catch(e){
  console.error("Scheduled check failed",e.code||e.message)
  await problem("Scheduled check failed",e.code||e.message)
  return new Response(null,{status:500})
 }finally{d?.release()}
}
