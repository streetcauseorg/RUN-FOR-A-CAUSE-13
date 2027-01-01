import test from "node:test"
import assert from "node:assert/strict"
import {network} from "../lib/guard.mjs"
import {paymentMode,createPayment} from "../lib/razorpay.mjs"
test("simulated payments only run on this computer",()=>{
 const local="http://127.0.0.1:3014"
 assert.equal(paymentMode({RFC_PAYMENTS:"sandbox",RFC_BASE_URL:local}),"sandbox")
 for(const env of [{RFC_BASE_URL:"https://rfc.streetcause.org"},{RFC_BASE_URL:"http://127.0.0.1.evil.test"},{},{RFC_BASE_URL:local,VERCEL:"1"}])
  assert.equal(paymentMode({RFC_PAYMENTS:"sandbox",...env}),"disabled")
 assert.equal(paymentMode({}),"disabled")
 assert.equal(paymentMode({RFC_PAYMENTS:"razorpay-test",VERCEL:"1"}),"razorpay-test")
})
test("real payments only run on the published site, with live keys",async()=>{
 const live={RFC_PAYMENTS:"razorpay-live",RFC_BASE_URL:"https://rfc.example.org",VERCEL:"1",VERCEL_ENV:"production"}
 assert.equal(paymentMode(live),"razorpay-live")
 assert.equal(paymentMode({...live,VERCEL_ENV:"preview"}),"disabled")
 assert.equal(paymentMode({...live,RFC_BASE_URL:"http://127.0.0.1:3014"}),"disabled")
 const real=globalThis.fetch,before={...process.env}
 let asked=0
 globalThis.fetch=async()=>{asked++;return Response.json({id:"qr_1",image_url:"https://example.org/q"})}
 try{
  for(const [mode,key,ok] of [["razorpay-live","rzp_live_x",true],["razorpay-live","rzp_test_x",false],["razorpay-test","rzp_live_x",false],["razorpay-test","rzp_test_x",true]]){
   Object.assign(process.env,live,{RFC_PAYMENTS:mode,RAZORPAY_KEY_ID:key,RAZORPAY_KEY_SECRET:"s",RAZORPAY_WEBHOOK_SECRET:"w"})
   const pay=createPayment({id:"RFC13-P-00001",type:"Pass",units:1,method:"QR",expires:Date.now()+1200000})
   if(ok)await pay;else await assert.rejects(pay,/keys/)
  }
  assert.equal(asked,2)
 }finally{globalThis.fetch=real;for(const k of Object.keys(process.env))if(!(k in before))delete process.env[k];Object.assign(process.env,before)}
})
test("networks are told apart",()=>{
 assert.equal(network("203.0.113.7"),network("::ffff:203.0.113.7"))
 assert.equal(network("2401:4900:1c5a::1"),network("2401:4900:1c5a:0:ab::9"))
 assert.notEqual(network("2401:4900:1c5a:1::1"),network("2401:4900:1c5a:2::1"))
 assert.equal(network("rubbish"),"unknown")
})
