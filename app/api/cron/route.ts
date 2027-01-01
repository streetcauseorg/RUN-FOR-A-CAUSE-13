import {database,hash} from "../../../lib/accounts.mjs"
import {sweep} from "../../../lib/orders.mjs"
import {timingSafeEqual} from "node:crypto"
// Called every minute by an outside scheduler with "Authorization: Bearer CRON_SECRET".
export async function POST(req:Request){
 const secret=process.env.CRON_SECRET
 if(!secret||secret.length<16||!timingSafeEqual(Buffer.from(hash(req.headers.get("authorization")||"")),Buffer.from(hash("Bearer "+secret))))return new Response(null,{status:403})
 let d
 try{
  d=await database()
  return Response.json(await sweep(d),{headers:{"Cache-Control":"no-store"}})
 }catch(e){
  console.error("Scheduled check failed",e.code||e.message)
  return new Response(null,{status:500})
 }finally{d?.release()}
}
