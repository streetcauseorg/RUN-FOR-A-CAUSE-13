import ExcelJS from "exceljs"
import {one,all,transaction} from "./db.mjs"
import {reportSales,reportScope} from "./views.mjs"
import headers from "./headers.json" with {type:"json"}

function stamp(ms){
 return ms?new Date(ms+19800000).toISOString().slice(0,19).replace("T"," "):""
}
const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]
function weekday(ms){return days[new Date(ms+19800000).getUTCDay()]}
// Writes rows straight to out, so a report of 100,000 sales does not have to fit in memory.
export async function workbook(d,m,params,out){
 const book=new ExcelJS.stream.xlsx.WorkbookWriter({stream:out,useStyles:true})
 await transaction(d,async()=>{
  // Every sheet describes the same moment, even if sales arrive meanwhile.
  await d.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
  await fill(d,m,params,book)
 })
 await book.commit()
}
async function fill(d,m,params,book){
 const {kind}=params,scope=reportScope(m,params)
 const people=await all(d,"SELECT m.*,u.phone FROM rfc13.members m JOIN rfc13.users u ON m.id=u.volunteer WHERE m.level!='Admin' ORDER BY length(m.id),m.id")
 const byId=new Map(people.map(p=>[p.id,p]))
 function hierarchy(p){
  const names={}
  for(let n=0;p&&n<5;n++,p=byId.get(p.parent))names[p.level]=p.name+" ("+p.id+")"
  return [names.L2,names.L4,names.L6]
 }
 function sheet(name,head){
  const ws=book.addWorksheet(name,{views:[{state:"frozen",ySplit:1}]})
  ws.columns=head.map(()=>({width:23}))
  ws.autoFilter={from:{row:1,column:1},to:{row:1,column:head.length}}
  const row=ws.addRow(head)
  row.eachCell(c=>{c.font={bold:true,color:{argb:"FFFFC72C"}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF081427"}}})
  row.commit()
  return {add:cells=>ws.addRow(cells).commit(),done:()=>ws.commit()}
 }
 const t=await one(d,reportSales+` SELECT coalesce(sum(units) FILTER (WHERE type='Pass'),0)::int AS passes,coalesce(sum(units) FILTER (WHERE type='Donation'),0)::int AS donations FROM picked WHERE status='Paid'`,...scope)
 if(kind!=="All"){
  const s=sheet("Summary",["RFC 13","Value"]),units=t.passes+t.donations
  for(const line of [["Passes",t.passes],["Donation units",t.donations],["Total units",units],["Amount",units*100],["Time zone","IST"]])s.add(line)
  s.done()
 }
 if(kind==="Volunteers")await volunteers(d,scope,people,byId,hierarchy,sheet)
 else await salesSheets(d,kind,scope,byId,hierarchy,sheet)
}
async function volunteers(d,scope,people,byId,hierarchy,sheet){
 const s=sheet("Volunteers",headers.Volunteers)
 const own=new Map((await all(d,reportSales+` SELECT owner,coalesce(sum(units) FILTER (WHERE type='Pass' AND status='Paid'),0)::int AS passes,(count(*) FILTER (WHERE type='Donation' AND status='Paid'))::int AS gifts,
  coalesce(sum(units) FILTER (WHERE type='Donation' AND status='Paid'),0)::int AS donations,min(paid) AS started,max(paid) AS sent FROM picked GROUP BY owner`,...scope)).map(r=>[r.owner,r]))
 const waiting=new Map((await all(d,"SELECT parent,count(*)::int AS n FROM rfc13.applications WHERE status='Pending' GROUP BY parent")).map(r=>[r.parent,r.n]))
 const requests=await all(d,"SELECT * FROM rfc13.applications ORDER BY number")
 const joinedBy=new Map(requests.filter(q=>q.status==="Approved").map(q=>[q.phone,q]))
 // Adds each person up into every senior above them.
 const below=new Map(people.map(p=>[p.id,{passes:0,gifts:0,donations:0,waiting:0,L6:0,L4:0,L2:0,L1:0}]))
 for(const p of people)for(let n=0,up=byId.get(p.parent);up&&n<5;n++,up=byId.get(up.parent)){
  const sum=below.get(up.id),mine=own.get(p.id)
  for(const k of ["passes","gifts","donations"])sum[k]+=mine?.[k]||0
  sum.waiting+=waiting.get(p.id)||0
  if(p.active)sum[p.level]++
 }
 const stats=r=>{const units=(r?.passes||0)+(r?.donations||0);return [r?.passes||0,r?.gifts||0,r?.donations||0,units,units*100]}
 for(const p of people){
  const mine=own.get(p.id),team=below.get(p.id),senior=byId.get(p.parent),reg=joinedBy.get(p.phone),joined=stamp(reg?.created)
  const units=stats(mine)[3]+stats(team)[3]
  s.add([p.id,p.name,p.phone,p.email,p.college,p.level,"",p.active?"Active":"Deactivated",reg?"Registration":"Sheet or Admin",senior?.name,senior?.phone,...hierarchy(p),joined.slice(0,10),joined.slice(11),"","",stamp(p.terms),"","",stamp(mine?.started),stamp(mine?.sent),...stats(mine),...stats(team),units,units*100,team.L4,team.L2,team.L1,team.waiting+(waiting.get(p.id)||0)])
 }
 for(const q of requests.filter(r=>r.status!=="Approved")){
  const joined=stamp(q.created)
  s.add(["",q.name,q.phone,q.email,q.college,q.level,"",q.status,"Registration",byId.get(q.parent)?.name,byId.get(q.parent)?.phone,...hierarchy(byId.get(q.parent)),joined.slice(0,10),joined.slice(11)])
 }
 s.done()
}
async function salesSheets(d,kind,scope,byId,hierarchy,sheet){
 const combined=kind==="All",name=kind==="Donation"?"Donations":"Pass sales"
 const head=combined?["Type",...headers[name]]:headers[name]
 function cells(o){
  const p=byId.get(o.owner),date=stamp(o.paid||o.created)
  const row=[date.slice(0,10),date.slice(11),weekday(o.paid||o.created),o.status==="Paid"?o.id:"",o.name,o.phone,o.email,o.units,o.units*100,o.status,o.method,o.payment,o.provider==="sandbox"?"":o.remote,o.owner,p?.name,p?.phone,p?.level,p?.college,...hierarchy(p),stamp(o.created),stamp(o.paid),stamp(o.expires),stamp(o.sent),stamp(o.resent),stamp(o.refunded),o.id]
  return combined?[o.type,...row]:row
 }
 // Newest first, 2,000 at a time, each batch starting after the last row of the one before.
 async function each(where,use){
  let created=8640000000000000,id="~"
  for(;;){
   const rows=await all(d,reportSales+` SELECT o.*,(SELECT min(e.sent) FROM rfc13.mail e WHERE e.order_id=o.id) AS sent FROM picked o WHERE ${where} AND (o.created,o.id)<($6::bigint,$7::text) ORDER BY o.created DESC,o.id DESC LIMIT 2000`,...scope,created,id)
   for(const o of rows)use({...o,status:o.status==="Pending"&&o.expires<=Date.now()?"Expired":o.status})
   if(rows.length<2000)return
   created=rows.at(-1).created;id=rows.at(-1).id
  }
 }
 const main=sheet(combined?"All sales":name,head),groups=[new Map(),new Map()]
 await each(combined?"true":"o.status IN ('Paid','Refunded')",o=>{
  main.add(cells(o))
  if(combined||o.status!=="Paid")return
  const at=stamp(o.paid)
  for(const [i,key] of [at.slice(0,10),at.slice(11,13)+":00"].entries()){
   const item=groups[i].get(key)||{count:0,units:0,day:weekday(o.paid)}
   item.count++;item.units+=o.units;groups[i].set(key,item)
  }
 })
 main.done()
 if(combined)return
 for(const [i,title] of ["By day","By hour"].entries()){
  const day=!i,s=sheet(title,[day?"Date":"Hour",...(day?["Day"]:[]),kind==="Pass"?"Bookings":"Donations","Units","Amount",...(day?["Running units"]:[])])
  let sum=0
  for(const [key,v] of [...groups[i]].sort(([a],[b])=>a<b?-1:1))s.add([key,...(day?[v.day]:[]),v.count,v.units,v.units*100,...(day?[sum+=v.units]:[])])
  s.done()
 }
 const rest=sheet("Not completed",head)
 await each("o.status NOT IN ('Paid','Refunded')",o=>rest.add(cells(o)))
 rest.done()
}
