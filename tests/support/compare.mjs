// Checks the database figures against the plain calculation in app/sales.mjs, on random teams and sales.
import assert from "node:assert/strict"
import {database,all} from "../../lib/db.mjs"
import {show} from "../../lib/views.mjs"
import {totals,descendants,rankings} from "../../app/sales.mjs"
const d=await database()
const people=(await all(d,"SELECT * FROM rfc13.members WHERE level!='Admin'")).map(p=>({...p,status:p.active?"Active":"Inactive"}))
const orders=await all(d,"SELECT * FROM rfc13.orders")
const waiting=await all(d,"SELECT * FROM rfc13.applications WHERE status='Pending'")
const units=rows=>{const t=totals(rows);return {passes:t.passes,donations:t.donations}}
const places=rows=>rows.map(p=>[p.id,p.units,p.rank].join()).sort()
let checks=0
const seen=level=>people.filter(p=>p.level===level&&p.active).slice(0,4)
for(const m of ["L8","L6","L4","L2","L1"].flatMap(seen).map(m=>({...m,terms:1}))){
 const team=descendants(people,m.id),next={L8:"L6",L6:"L4",L4:"L2",L2:"L1"}[m.level]
 for(const view of ["dashboard","team"]){
  const r=await show(d,m,{view})
  assert.deepEqual(r.own,units(orders.filter(o=>o.owner===m.id)));assert.deepEqual(r.team,units(orders.filter(o=>team.has(o.owner))))
  if(next){
   assert.equal(r.active,people.filter(p=>p.active&&team.has(p.id)).length)
   assert.equal(r.waiting,waiting.filter(q=>q.parent===m.id||team.has(q.parent)).length)
   const full=rankings(people,orders,m.id,next),board=r.board.rows
   if(view==="team"){assert.deepEqual(places(board),places(full));assert.deepEqual(board.map(p=>p.units),full.map(p=>p.units))}
   else assert.deepEqual(board.map(p=>p.units),full.slice(0,m.level==="L2"?10:50).map(p=>p.units))
  }
  checks++
 }
 if(["L4","L6","L8"].includes(m.level))for(const b of await show(d,m,{view:"leaderboard"})){
  const limit=Number(b.title.match(/Top (\d+)/)?.[1])||Infinity
  assert.deepEqual(b.rows.map(p=>[p.units,p.rank]),rankings(people,orders,m.id,b.level,limit).map(p=>[p.units,p.rank]));checks++
 }
 const global=["L8","L6"].includes(m.level),scope=orders.filter(o=>global||o.owner===m.id||team.has(o.owner))
 const r=await show(d,m,{view:"report",kind:"All"})
 assert.equal(r.total,scope.length);assert.equal(r.units,totals(scope).units);checks++
 for(const p of people.slice(0,60)){
  const allowed=global||p.id===m.id||team.has(p.id)
  await (allowed?show(d,m,{view:"team",id:p.id}):assert.rejects(show(d,m,{view:"team",id:p.id})));checks++
 }
}
console.log("MATCHED "+checks);process.exit(0)
