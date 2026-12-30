import ExcelJS from "exceljs"
import templates from "./templates.json"
import sample from "./sample.json"
import {descendants,totals,statusAt} from "./sales.mjs"

type Sale=typeof sample.sales[number]&{expires?:number}
export async function downloadExcel(title:string,sales:Sale[],now:number){
 const book=new ExcelJS.Workbook()
 function sheet(name:string,rows:any[][]){
  const ws=book.addWorksheet(name,{views:[{state:"frozen",ySplit:1}]})
  ws.addRows(rows)
  ws.getRow(1).eachCell(cell=>{
   cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF081427"}}
   cell.font={bold:true,color:{argb:"FFFFC72C"}}
  })
  ws.columns.forEach((col,i)=>col.width=Math.min(44,Math.max(14,...rows.map(r=>String(r[i]??"").length+3))))
  if(rows.length>1)ws.autoFilter={from:{row:1,column:1},to:{row:rows.length,column:rows[0].length}}
 }
 const volunteers=title.startsWith("Volunteer")
 const combined=title.startsWith("All")
 const pass=title.startsWith("Pass")
 const list=sales.filter(s=>volunteers||combined||s.type===(pass?"Pass":"Donation"))
 const confirmed=list.filter(s=>s.status==="Paid")
 const summary=totals(confirmed)
 if(!combined)sheet("Summary",[[title,"Value"],["Paid transactions",confirmed.length],["Passes",summary.passes],["Donation units",summary.donations],["Units",summary.units],["Amount (INR)",summary.amount],["Time zone","IST"]])
 if(volunteers){
  sheet("Volunteers",templates.Volunteers.map((r,i)=>{
   if(!i||!r[0])return r
   const ids=descendants(sample.people,r[0])
   const stats=(rows:Sale[])=>{
    const t=totals(rows)
    return [t.passes,rows.filter(s=>s.type==="Donation").length,t.donations,t.units,t.amount]
   }
   const own=confirmed.filter(s=>s.owner===r[0])
   const team=confirmed.filter(s=>ids.has(s.owner))
   const total=totals([...own,...team])
   return [...r.slice(0,23),...stats(own),...stats(team),total.units,total.amount,...r.slice(35)]
  }))
 }else{
  const template=pass?templates["Pass sales"]:templates.Donations
  const header=combined?["Type",...template[0]]:template[0]
  const output=list.map(s=>{
   const ref=s.type==="Pass"?templates["Pass sales"]:templates.Donations
   const original=ref.find(row=>row[3]===s.id)
   const owner=templates.Volunteers.find(r=>r[0]===s.owner)
   const ist=(date:number)=>new Date(date+19800000).toISOString().slice(0,19).replace("T"," ")
   const start=ist(Date.parse(s.date))
   const row=original||[start.slice(0,10),start.slice(11),new Date(s.date).toLocaleString("en-IN",{weekday:"long",timeZone:"Asia/Kolkata"}),s.id,s.name,"","",s.units,s.units*100,statusAt(s,now),s.method,"","",s.owner,owner?.[1],owner?.[2],owner?.[5],owner?.[4],...owner.slice(11,14),start,"",s.expires?ist(s.expires):"","","","",s.id]
   return combined?[s.type,...row]:row
  })
  sheet(combined?"All sales":pass?"Pass sales":"Donations",[header,...output.filter(r=>combined||["Paid","Refunded"].includes(String(r[9])))])
  if(!combined){
   for(const daily of [true,false]){
    const groups=new Map<string,number[]>()
    for(const r of output.filter(r=>r[9]==="Paid")){
     const key=daily?String(r[0]).slice(0,10):String(r[1]).slice(0,2)+":00"
     const g=groups.get(key)||[0,0]
     groups.set(key,[g[0]+1,g[1]+Number(r[7])])
    }
    let running=0
    sheet(daily?"By day":"By hour",[[daily?"Date":"Hour",...(daily?["Day"]:[]),pass?"Bookings":"Donations",pass?"Passes":"Units","Amount",...(daily?["Running units"]:[])],...[...groups].sort().map(([k,[count,n]])=>[k,...(daily?[new Date(k).toLocaleString("en-IN",{weekday:"long",timeZone:"Asia/Kolkata"})]:[]),count,n,n*100,...(daily?[running+=n]:[])])])
   }
   sheet("Not completed",[header,...output.filter(r=>!["Paid","Refunded"].includes(String(r[9])))])
  }
 }
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}))
 a.download=title+".xlsx"
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
