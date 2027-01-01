import {randomBytes} from "node:crypto"
// Test providers never take real money. Their passes only work while that same mode is on.
export const testProviders=["sandbox","razorpay-test"]
export function paymentMode(env=process.env){
 const mode=env.RFC_PAYMENTS
 if(mode==="razorpay-test")return mode
 // Real money only on the published site, never on a Vercel preview.
 if(mode==="razorpay-live")return env.VERCEL&&env.VERCEL_ENV!=="production"||!env.RFC_BASE_URL?.startsWith("https://")?"disabled":mode
 if(mode!=="sandbox"||env.VERCEL)return "disabled"
 // Simulated payments only ever run on this computer.
 try{return ["127.0.0.1","localhost"].includes(new URL(env.RFC_BASE_URL).hostname)?mode:"disabled"}catch{return "disabled"}
}
export const viaRazorpay=mode=>mode==="razorpay-test"||mode==="razorpay-live"
async function call(path,body){
 const key=process.env.RAZORPAY_KEY_ID,secret=process.env.RAZORPAY_KEY_SECRET
 if(!key?.startsWith(paymentMode()==="razorpay-live"?"rzp_live_":"rzp_test_")||!secret||!process.env.RAZORPAY_WEBHOOK_SECRET)throw Error("The Razorpay keys are missing or belong to the other mode.")
 const res=await fetch("https://api.razorpay.com/v1/"+path,{method:body?"POST":"GET",headers:{authorization:"Basic "+Buffer.from(key+":"+secret).toString("base64"),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error("Razorpay answered "+res.status)
 return await res.json()
}
export async function createPayment(o){
 const qr=o.method==="QR",amount=o.units*10000,until=Math.floor(o.expires/1000)
 const result=qr
  ?await call("payments/qr_codes",{type:"upi_qr",name:"RFC 13",usage:"single_use",fixed_amount:true,payment_amount:amount,close_by:until})
  :await call("payment_links",{amount,currency:"INR",reference_id:o.id+"-"+randomBytes(4).toString("hex"),description:"RFC 13 "+o.type,expire_by:until,accept_partial:false})
 const url=qr?result.image_url:result.short_url
 if(!result.id||!url?.startsWith("https://"))throw Error("Razorpay sent an incomplete reply.")
 return {remote:result.id,url}
}
// Captured payments on one sale, with any refunds, straight from Razorpay.
export async function paymentsFor(o){
 const ref=encodeURIComponent(o.remote),found=[]
 if(o.method==="QR")found.push(...((await call("payments/qr_codes/"+ref+"/payments")).items||[]))
 else for(const p of (await call("payment_links/"+ref)).payments||[])
  if(["captured","refunded"].includes(p.status))found.push(await call("payments/"+encodeURIComponent(p.payment_id)))
 const list=found.filter(p=>["captured","refunded"].includes(p.status)&&p.currency==="INR")
 for(const p of list)p.refunds=p.amount_refunded>0?((await call("payments/"+encodeURIComponent(p.id)+"/refunds")).items||[]).filter(r=>r.status==="processed"):[]
 return list
}
