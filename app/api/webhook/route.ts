import {database} from "../../../lib/accounts.mjs"
import {settle,refund} from "../../../lib/orders.mjs"
import {createHmac,timingSafeEqual} from "node:crypto"
export async function POST(req:Request){
 const key=process.env.RAZORPAY_WEBHOOK_SECRET
 if(!key||process.env.RFC_PAYMENTS!=="razorpay-test")return new Response(null,{status:403})
 const raw=Buffer.from(await req.arrayBuffer())
 const actual=Buffer.from(req.headers.get("x-razorpay-signature")||"","hex")
 const expected=createHmac("sha256",key).update(raw).digest()
 if(actual.length!==expected.length||!timingSafeEqual(expected,actual))return new Response(null,{status:403})
 const d=await database()
 try{
  const {event,payload}=JSON.parse(raw.toString())
  const p=payload.payment?.entity
  if(event==="payment.refunded"&&p?.currency==="INR")await refund(d,p.id,p.amount_refunded)
  if(["payment_link.paid","qr_code.credited"].includes(event)&&p?.status==="captured"&&p.currency==="INR"){
   await settle(d,payload.payment_link?.entity?.id||payload.qr_code?.entity?.id,"razorpay-test",p.id,p.amount,p.created_at*1000)
  }
  return Response.json({ok:true})
 }catch{return new Response(null,{status:400})}finally{d.release()}
}
