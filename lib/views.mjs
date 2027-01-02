import {check,settings} from "./portal.mjs"
import {all,one} from "./db.mjs"
import {viaRazorpay} from "./razorpay.mjs"

// What each screen needs, worked out in the database. Lists come 50 at a time.
const size=50
const levels=["L8","L6","L4","L2","L1"]
// Everyone below $1, at any level.
const team="team AS (SELECT id,1 AS depth FROM rfc13.members WHERE parent=$1 UNION SELECT m.id,t.depth+1 FROM rfc13.members m JOIN team t ON m.parent=t.id WHERE t.depth<6)"
// $1 and everyone below, as a list, so the sales index is used instead of reading every sale.
const reach="ARRAY(SELECT $1::text UNION ALL SELECT id FROM team)"
const isAdmin=m=>m.level==="Admin"
export const isGlobal=m=>isAdmin(m)||["L8","L6"].includes(m.level)
const words=b=>String(b.q||"").trim().toLowerCase().slice(0,200)
const skip=b=>size*Math.max(0,Math.min(100000,Math.floor(Number(b.p))||0))
const cut=rows=>({rows:rows.slice(0,size),more:rows.length>size})
const saleState="CASE WHEN o.status='Pending' AND o.expires<=extract(epoch FROM now())*1000 THEN 'Expired' ELSE o.status END AS status"

// People may open themselves and anyone below them. L6, L8 and Admin may open everyone.
async function member(d,m,id){
 if(!id||id===m.id)return m
 const row=await one(d,`WITH RECURSIVE up AS (SELECT id,parent,1 AS depth FROM rfc13.members WHERE id=$1 UNION SELECT p.id,p.parent,up.depth+1 FROM rfc13.members p JOIN up ON p.id=up.parent WHERE up.depth<6)
  SELECT id,name,level,parent,college,active FROM rfc13.members WHERE id=$1 AND level!='Admin' AND ($3 OR EXISTS(SELECT 1 FROM up WHERE id=$2))`,String(id),m.id,isGlobal(m))
 check(row,"This volunteer is not in your team.")
 return row
}
// The best sellers of one level below root, with everything their own team sold.
async function board(d,root,level,{limit=100000,q="",offset=0}={}){
 const rows=await all(d,`WITH RECURSIVE ${team},
  sold AS (SELECT owner,sum(units)::int AS units FROM rfc13.orders WHERE status='Paid' AND owner=ANY(${reach}) GROUP BY owner),
  tree AS (SELECT owner AS at,units,1 AS depth FROM sold UNION ALL SELECT m.parent,t.units,t.depth+1 FROM tree t JOIN rfc13.members m ON m.id=t.at WHERE m.parent<>'' AND t.depth<6),
  credit AS (SELECT at,sum(units)::int AS units FROM tree GROUP BY at),
  ranked AS (SELECT m.id,m.name,m.level,m.college,coalesce(c.units,0) AS units,rank() OVER (ORDER BY coalesce(c.units,0) DESC)::int AS rank,row_number() OVER (ORDER BY coalesce(c.units,0) DESC,lower(m.name),m.id) AS place
   FROM rfc13.members m JOIN team USING(id) LEFT JOIN credit c ON c.at=m.id WHERE m.level=$2 AND m.active=1)
  SELECT id,name,level,college,units,rank FROM ranked WHERE place<=$3 AND ($4='' OR strpos(lower(id||' '||name||' '||coalesce(college,'')),$4)>0) ORDER BY place LIMIT ${size+1} OFFSET $5`,root,level,limit,q,offset)
 return cut(rows)
}
async function sums(d,m,user){
 const everything=isAdmin(m)&&user.id===m.id
 const rows=await all(d,`WITH RECURSIVE ${team} SELECT owner=$1 AS own,type,sum(units)::int AS units FROM rfc13.orders WHERE status='Paid' AND ($2 OR owner=ANY(${reach})) GROUP BY 1,2`,user.id,everything)
 const pick=(own,type)=>rows.find(r=>r.own===own&&r.type===type)?.units||0
 const make=own=>({passes:pick(own,"Pass"),donations:pick(own,"Donation")})
 return {own:make(true),team:make(false)}
}
async function team_(d,m,b){
 const user=await member(d,m,b.id),self=user.id===m.id,everything=isAdmin(m)&&self,next=levels[levels.indexOf(user.level)+1]
 const result={user:{id:user.id,name:user.name,level:user.level,parent:user.parent,college:user.college,active:user.active},...await sums(d,m,user)}
 result.parentName=(await one(d,"SELECT name FROM rfc13.members WHERE id=$1",user.parent))?.name||""
 if(user.level!=="L1")Object.assign(result,await one(d,`WITH RECURSIVE ${team} SELECT
  (SELECT count(*)::int FROM rfc13.members WHERE active=1 AND level!='Admin' AND ($2 OR id IN (SELECT id FROM team))) AS active,
  (SELECT count(*)::int FROM rfc13.applications WHERE status='Pending' AND ($2 OR parent=$1 OR parent IN (SELECT id FROM team))) AS waiting`,user.id,everything))
 if(next&&!isAdmin(user)){
  // An L2's own dashboard shows only their ten best L1s. My Team shows everyone.
  const top=b.view==="dashboard"&&user.level==="L2"
  result.board=await board(d,user.id,next,top?{limit:10}:{q:words(b),offset:skip(b)})
 }
 if(b.view==="dashboard")result.latest=(await sales(d,m,{})).rows.slice(0,5)
 return result
}
async function sales(d,m,b){
 return cut(await all(d,`SELECT o.id,o.name,o.type,o.units,o.created,${saleState} FROM rfc13.orders o
  WHERE ($1 OR o.owner=$2) AND ($3='' OR strpos(lower(o.id||' '||o.name||' '||o.phone||' '||o.email),$3)>0) ORDER BY o.created DESC,o.id DESC LIMIT ${size+1} OFFSET $4`,isAdmin(m),m.id,words(b),skip(b)))
}
async function leaderboard(d,m){
 check(["L4","L6","L8"].includes(m.level))
 const list=m.level==="L4"?[["All L2s","L2"],["Top 20 L1s","L1",20]]:[["All L4s","L4"],["Top 10 L2s","L2",10],["Top 50 L1s","L1",50]]
 const result=[]
 for(const [title,level,limit] of list)result.push({title,level,...await board(d,m.id,level,{limit})})
 return result
}
async function requests(d,m,b){
 check(m.level!=="L1")
 return cut(await all(d,`SELECT a.number,a.name,a.college,a.level,a.phone,a.email,a.address,EXISTS(SELECT 1 FROM rfc13.id_proofs i WHERE i.application=a.number) AS proof,a.parent,a.created,p.name AS "parentName",p.active AS "parentActive" FROM rfc13.applications a LEFT JOIN rfc13.members p ON p.id=a.parent
  WHERE a.status='Pending' AND ($1 OR a.parent=$2) ORDER BY a.number LIMIT ${size+1} OFFSET $3`,isAdmin(m),m.id,skip(b)))
}
// Report dates are Indian dates, both ends included.
export function period(b){
 const day=(text,add)=>{
  if(!text)return null
  const at=Date.parse(text+"T00:00:00+05:30")
  check(/^\d{4}-\d\d-\d\d$/.test(text)&&!Number.isNaN(at),"Check the dates.")
  return at+add
 }
 return [day(b.start,0)??0,day(b.end,86400000)??8640000000000000]
}
// The sales one person may report on. Uses $1 to $5.
export const reportSales=`WITH RECURSIVE ${team}, picked AS (SELECT o.* FROM rfc13.orders o WHERE ($2 OR o.owner=ANY(${reach})) AND ($3='All' OR o.type=$3) AND coalesce(o.paid,o.created)>=$4 AND coalesce(o.paid,o.created)<$5)`
export function reportScope(m,b){
 check(["All","Pass","Donation","Volunteers"].includes(b.kind)&&(b.kind!=="Volunteers"||isGlobal(m)))
 return [m.id,isGlobal(m),b.kind==="Volunteers"?"All":b.kind,...period(b)]
}
async function report(d,m,b){
 const scope=reportScope(m,b)
 if(b.kind==="Volunteers")return {people:(await one(d,"SELECT count(*)::int AS n FROM rfc13.members WHERE level!='Admin'")).n,rows:[],more:false}
 const {units,total}=await one(d,reportSales+" SELECT coalesce(sum(units) FILTER (WHERE status='Paid'),0)::int AS units,count(*)::int AS total FROM picked",...scope)
 return {units,total,...cut(await all(d,reportSales+` SELECT o.id,o.created,o.owner,o.type,o.units,${saleState} FROM picked o ORDER BY o.created DESC,o.id DESC LIMIT ${size+1} OFFSET $6`,...scope,skip(b)))}
}
async function people(d,m,b){
 const filters={Active:"m.active=1",Deactivated:"m.active=0","Not signed in yet":"m.active=1 AND u.must_change>0"}
 const where=`m.level!='Admin' AND ${filters[b.show]||"true"} AND ($1='' OR strpos(lower(concat_ws(' ',m.id,m.name,m.college,m.email,u.phone)),$1)>0)`
 const from="FROM rfc13.members m JOIN rfc13.users u ON u.volunteer=m.id LEFT JOIN rfc13.members p ON p.id=m.parent WHERE "+where
 return {total:(await one(d,"SELECT count(*)::int AS n "+from,words(b))).n,
  ...cut(await all(d,`SELECT m.id,m.name,m.level,m.parent,m.college,m.active,m.scanner,m.email,m.address,u.phone,u.must_change>0 AS fresh,p.name AS "parentName" ${from} ORDER BY length(m.id),m.id LIMIT ${size+1} OFFSET $2`,words(b),skip(b)))}
}
const adminViews={
 people,
 seniors:d=>all(d,"SELECT id,name,level FROM rfc13.members WHERE active=1 AND level IN ('L8','L6','L4','L2') ORDER BY name,id"),
 config:settings,
 audit:async(d,m,b)=>cut(await all(d,`SELECT * FROM rfc13.audit ORDER BY at DESC LIMIT ${size+1} OFFSET $1`,skip(b))),
 review:async(d,m,b)=>({...cut(await all(d,`SELECT i.payment,i.order_id,i.amount,i.reason,i.created,o.name FROM rfc13.payment_issues i JOIN rfc13.orders o ON o.id=i.order_id ORDER BY i.created DESC LIMIT ${size+1} OFFSET $1`,skip(b))),
  problems:await all(d,"SELECT hour,place,code,n FROM rfc13.problems WHERE place<>'Payment needs review' AND hour>$1 ORDER BY hour DESC LIMIT 50",Date.now()-7*86400000)})
}
const views={
 dashboard:team_,team:team_,sales,leaderboard,requests,report,
 // Waiting for a buyer to pay: a cheap look at one sale, without asking Razorpay.
 async sale(d,m,b){
  const row=await one(d,`SELECT o.id,o.name,o.type,o.units,o.method,o.provider,o.url,o.token,o.created,o.expires,o.paid,o.payment,${saleState} FROM rfc13.orders o WHERE o.id=$1 AND ($2 OR o.owner=$3)`,String(b.id),isAdmin(m),m.id)
  check(row,"Sale not found.")
  return {...row,hosted:viaRazorpay(row.provider)}
 }
}
export async function show(d,m,b){
 check(m?.terms)
 if(Object.hasOwn(views,b.view))return await views[b.view](d,m,b)
 check(isAdmin(m)&&Object.hasOwn(adminViews,b.view))
 return await adminViews[b.view](d,m,b)
}
