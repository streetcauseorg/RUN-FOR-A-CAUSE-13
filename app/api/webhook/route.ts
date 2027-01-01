import {database} from "../../../lib/accounts.mjs"
import {settle,refund} from "../../../lib/orders.mjs"
import {problem} from "../../../lib/guard.mjs"
import {paymentMode,viaRazorpay} from "../../../lib/razorpay.mjs"
import {sendSoon} from "../../../lib/mail.mjs"
import {after} from "next/server"
import {createHmac,timingSafeEqual} from "node:crypto"
// 200 means "stop sending this". 500 asks Razorpay to try again later.
export async function POST(req:Request){
 const key=process.env.RAZORPAY_WEBHOOK_SECRET,mode=paymentMode()
 if(!key||!viaRazorpay(mode))return new Response(null,{status:403})
 const raw=Buffer.from(await req.arrayBuffer())
 const actual=Buffer.from(req.headers.get("x-razorpay-signature")||"","hex")
 const expected=createHmac("sha256",key).update(raw).digest()
 if(actual.length!==expected.length||!timingSafeEqual(expected,actual))return new Response(null,{status:403})
 let body
 try{body=JSON.parse(raw.toString())}catch{return new Response(null,{status:400})}
 const entity=(name:string)=>body?.payload?.[name]?.entity
 const p=entity("payment"),r=entity("refund")
 const source=body?.event==="qr_code.credited"?entity("qr_code"):body?.event==="payment_link.paid"?entity("payment_link"):null
 const paid=source?.id&&p?.id&&p.status==="captured"&&p.currency==="INR"
 const returned=body?.event==="refund.processed"&&r?.id&&r.payment_id&&r.currency==="INR"
 if(!paid&&!returned)return Response.json({result:"ignored"})
 let d
 try{
  d=await database()
  const result=paid?await settle(d,source.id,mode,p.id,p.amount,p.created_at*1000):await refund(d,r)
  if(result==="paid")after(()=>sendSoon())
  return Response.json({result})
 }catch(e){
  console.error("Payment confirmation failed",body.event,e.code||e.message)
  await problem("Payment confirmation failed",e.code||e.message)
  return new Response(null,{status:500})
 }finally{d?.release()}
}
