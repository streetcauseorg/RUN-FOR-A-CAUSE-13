// Stands in for Razorpay in tests. Loaded with NODE_OPTIONS=--import. No request leaves the computer.
import {readFileSync} from "node:fs"
const real=globalThis.fetch;let n=0
globalThis.fetch=async(url,options)=>{
 const s=String(url?.url||url)
 if(!s.startsWith("https://api.razorpay.com/v1/"))return real(url,options)
 const path=s.slice(28)
 if(options?.method==="POST"){
  const body=JSON.parse(options.body),qr=path.startsWith("payments/qr_codes")
  if((body.amount||body.payment_amount)===990000)return Response.json({error:{}},{status:500})
  const id=(qr?"qr_":"plink_")+(++n)
  return Response.json({id,[qr?"image_url":"short_url"]:"https://rzp.test/"+id})
 }
 const reply=JSON.parse(readFileSync(process.env.RAZORPAY_STUB,"utf8"))[path]
 return reply?Response.json(reply):Response.json({error:{}},{status:500})
}
