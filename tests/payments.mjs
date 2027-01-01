import test from "node:test"
import assert from "node:assert/strict"
import {paymentMode} from "../lib/razorpay.mjs"
test("simulated payments only run on this computer",()=>{
 const local="http://127.0.0.1:3014"
 assert.equal(paymentMode({RFC_PAYMENTS:"sandbox",RFC_BASE_URL:local}),"sandbox")
 for(const env of [{RFC_BASE_URL:"https://rfc.streetcause.org"},{RFC_BASE_URL:"http://127.0.0.1.evil.test"},{},{RFC_BASE_URL:local,VERCEL:"1"}])
  assert.equal(paymentMode({RFC_PAYMENTS:"sandbox",...env}),"disabled")
 assert.equal(paymentMode({}),"disabled")
 assert.equal(paymentMode({RFC_PAYMENTS:"razorpay-test",VERCEL:"1"}),"razorpay-test")
})
