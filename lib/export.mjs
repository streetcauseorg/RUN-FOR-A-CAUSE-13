import ExcelJS from "exceljs"
import {one,all,check,snapshot} from "./portal.mjs"
import {descendants,totals} from "../app/sales.mjs"
import headers from "./headers.json" with {type:"json"}

function stamp(ms){
 return ms?new Date(ms+19800000).toISOString().slice(0,19).replace("T"," "):""
}
function weekday(ms){return new Date(ms).toLocaleString("en-IN",{weekday:"long",timeZone:"Asia/Kolkata"})}
export async function workbook(d,m,params){
 check(m?.terms)
 const {kind,start,end}=params
 const global=["Admin","L8","L6"].includes(m.level)
 check(["All","Pass","Donation","Volunteers"].includes(kind)&& (kind!=="Volunteers"||global))
 const data=await snapshot(d,m)
 const ids=new Set(data.people.map(p=>p.id))
 const people=(await all(d,"SELECT m.*,u.phone FROM rfc13.members m JOIN rfc13.users u ON m.id=u.volunteer WHERE m.level!='Admin'")).filter(p=>ids.has(p.id))
 const byId=new Map(people.map(p=>[p.id,p]))
 function hierarchy(p){
  const names={}
  for(let n=0;p&&n<5;n++,p=byId.get(p.parent))names[p.level]=p.name+" ("+p.id+")"
  return [names.L2,names.L4,names.L6]
 }
 const selected=new Map(data.orders.filter(r=>{
  const date=stamp(r.paid||r.created).slice(0,10)
  return (kind==="Volunteers"||kind==="All"||r.type===kind)&&(!start||date>=start)&&(!end||date<=end)
 }).map(o=>[o.id,o.status]))
 const orders=(await all(d,"SELECT * FROM rfc13.orders ORDER BY created DESC")).filter(o=>selected.has(o.id)).map(o=>({...o,status:selected.get(o.id)}))
 const emailed=new Map((await all(d,"SELECT order_id,min(sent) AS sent FROM rfc13.mail WHERE sent IS NOT NULL AND order_id IS NOT NULL GROUP BY order_id")).map(r=>[r.order_id,r.sent]))
 const book=new ExcelJS.Workbook()
 function sheet(name,rows){
  const ws=book.addWorksheet(name,{views:[{state:"frozen",ySplit:1}]})
  ws.addRows(rows)
  ws.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:"FFFFC72C"}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF081427"}}})
  ws.columns.forEach(c=>c.width=23)
  if(rows.length>1)ws.autoFilter={from:{row:1,column:1},to:{row:rows.length,column:rows[0].length}}
 }
 const total=totals(orders)
 if(kind!=="All")sheet("Summary",[["RFC 13","Value"],["Passes",total.passes],["Donation units",total.donations],["Total units",total.units],["Amount",total.amount],["Time zone","IST"]])
 if(kind==="Volunteers"){
  const rows=[headers.Volunteers]
  function stats(list){
   const t=totals(list)
   return [t.passes,list.filter(o=>o.type==="Donation"&&o.status==="Paid").length,t.donations,t.units,t.amount]
  }
  const requests=await all(d,"SELECT * FROM rfc13.applications")
  for(const p of people){
   const team=descendants(people,p.id)
   const individual=orders.filter(o=>o.owner===p.id),others=orders.filter(o=>team.has(o.owner))
   const t=totals([...individual,...others])
   const senior=byId.get(p.parent)
   const reg=requests.find(q=>q.phone===p.phone&&q.status==="Approved")
   const joined=stamp(reg?.created)
   const dates=individual.filter(o=>o.paid).map(o=>o.paid).sort((a,b)=>a-b)
   const count=level=>people.filter(v=>v.active&&v.level===level&&team.has(v.id)).length
   rows.push([p.id,p.name,p.phone,p.email,p.college,p.level,"",p.active?"Active":"Deactivated",reg?"Registration":"Sheet or Admin",senior?.name,senior?.phone,...hierarchy(p),joined.slice(0,10),joined.slice(11),"","",stamp(p.terms),"","",stamp(dates[0]),stamp(dates.at(-1)),...stats(individual),...stats(others),t.units,t.amount,count("L4"),count("L2"),count("L1"),data.waiting.filter(q=>team.has(q.parent)||q.parent===p.id).length])
  }
  for(const q of requests.filter(r=>r.status!=="Approved")){
   const joined=stamp(q.created)
   rows.push(["",q.name,q.phone,q.email,q.college,"L1","",q.status,"Registration",byId.get(q.parent)?.name,byId.get(q.parent)?.phone,...hierarchy(byId.get(q.parent)),joined.slice(0,10),joined.slice(11)])
  }
  sheet("Volunteers",rows)
 }else{
  const name=kind==="Donation"?"Donations":"Pass sales"
  const combined=kind==="All"
  const head=combined?["Type",...headers[name]]:headers[name]
  function row(o){
   const p=byId.get(o.owner),date=stamp(o.paid||o.created)
   const cells=[date.slice(0,10),date.slice(11),weekday(o.paid||o.created),o.status==="Paid"?o.id:"",o.name,o.phone,o.email,o.units,o.units*100,o.status,o.method,o.payment,o.provider==="sandbox"?"":o.remote,o.owner,p?.name,p?.phone,p?.level,p?.college,...hierarchy(p),stamp(o.created),stamp(o.paid),stamp(o.expires),stamp(emailed.get(o.id)),stamp(o.resent),stamp(o.refunded),o.id]
   return combined?[o.type,...cells]:cells
  }
  sheet(combined?"All sales":name,[head,...orders.filter(o=>combined||o.status==="Paid"||o.status==="Refunded").map(row)])
  if(!combined){
   for(const day of [true,false]){
    const groups=new Map()
    for(const o of orders.filter(o=>o.status==="Paid")){
     const key=day?stamp(o.paid).slice(0,10):stamp(o.paid).slice(11,13)+":00"
     const item=groups.get(key)||{count:0,units:0,day:weekday(o.paid)}
     item.count++;item.units+=o.units;groups.set(key,item)
    }
    let sum=0
    sheet(day?"By day":"By hour",[[day?"Date":"Hour",...(day?["Day"]:[]),kind==="Pass"?"Bookings":"Donations","Units","Amount",...(day?["Running units"]:[])],...[...groups].sort().map(([key,v])=>[key,...(day?[v.day]:[]),v.count,v.units,v.units*100,...(day?[sum+=v.units]:[])])])
   }
   sheet("Not completed",[head,...orders.filter(o=>!["Paid","Refunded"].includes(o.status)).map(row)])
  }
 }
 return book.xlsx.writeBuffer()
}
