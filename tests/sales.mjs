import test from "node:test"
import assert from "node:assert/strict"
import {totals} from "../app/sales.mjs"
test("only paid passes and donation units earn credit",()=>{
 assert.deepEqual(totals([{type:"Pass",units:3,status:"Paid"},{type:"Donation",units:5,status:"Paid"},{type:"Pass",units:4,status:"Pending"}]),{passes:3,donations:5,units:8,amount:800})
})
import sample from "../app/sample.json" with {type:"json"}
import {descendants,saleUnits,settle,statusAt} from "../app/sales.mjs"
test("workbook reconciliation and team scope",()=>{
 const summary=id=>{
  const team=descendants(sample.people,id)
  return totals(sample.sales.filter(r=>r.owner===id||team.has(r.owner)))
 }
 assert.deepEqual(summary("V0001"),{passes:351,donations:539,units:890,amount:89000})
 assert.equal(summary("V0005").units,116)
 assert.equal(summary("V0007").units,86)
})
test("donation increments and expiration",()=>{
 assert.equal(saleUnits("Donation",300),3)
 for(const n of [0,150,-100]) assert.throws(()=>saleUnits("Donation",n))
 const rows=[{id:"1",status:"Pending",expires:10,type:"Pass",units:2}]
 assert.equal(statusAt(rows[0],10),"Expired")
 assert.equal(totals(settle(rows,"1",10)).units,0)
 assert.equal(totals(settle(settle(rows,"1",9),"1",9)).units,2)
})

import {rankings} from "../app/sales.mjs"
test("leaderboards use team totals, enforce scope and share places",()=>{
 const {people,sales}=sample
 const leaders=rankings(people,sales,"V0001","L2")
 assert.equal(leaders.find(p=>p.id==="V0005").units,116)
 assert.equal(rankings(people,sales,"V0001","L2",10).length,10)
 assert.deepEqual(rankings(people,[],"V0005","L1").map(p=>p.rank),[1,1,1])
 assert.equal(rankings(people,sales,"V0007","L1").length,0)
})
