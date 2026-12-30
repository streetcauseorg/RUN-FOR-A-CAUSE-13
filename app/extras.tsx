import {useState} from "react"
import sample from "./sample.json"
import {statusAt} from "./sales.mjs"

export function Reports({sales,global,now}:{sales:typeof sample.sales,global:boolean,now:number}){
 const [selected,select]=useState("")
 const reports=["Pass sales report","Donation report","All sales, one sheet"]
 if(global)reports.unshift("Volunteer report")
 function table(title:string){
  if(title==="Volunteer report")return [["Number","Name","Level","Senior","Status"],...sample.people.map(p=>[p.id,p.name,p.level,p.parent,p.status])]
  const type=title.split(" ")[0]
  return [["Date (IST)","Volunteer","Buyer","Type","Units","Amount (INR)","Status","Method"],...sales.filter(s=>type==="All"||s.type===type).map(s=>[
   new Date(s.date).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}),s.owner,s.name,s.type,String(s.units),String(s.units*100),statusAt(s,now)
  ])]
 }
 const [notice,notify]=useState("")
 async function excel(title:string){
  notify("Preparing workbook...")
  try{await (await import("./workbook")).downloadExcel(title,sales,now);notify("")}
  catch{notify("Could not create the workbook. Please retry.")}
 }
 function download(title:string){
  const csv=table(title).map(row=>row.map(v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n")
  const a=document.createElement("a")
  a.href=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}))
  a.download=title+".csv"
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 if(selected)return <><h2>{selected}</h2><p><button onClick={()=>select("")}>All reports</button> <button onClick={()=>excel(selected)}>Excel</button> <button onClick={()=>download(selected)}>Download CSV</button></p>
 <p role="status">{notice}</p><div className="table"><table><tbody>{table(selected).map((row,i)=><tr key={i}>{row.map((v,j)=>i?<td key={j}>{v}</td>:<th key={j}>{v}</th>)}</tr>)}</tbody></table></div></>
 return <><p>{global?"These cover all of RFC 13.":"These cover your own sales and any team you manage."} All dates and times are Indian time.</p>
 <p role="status">{notice}</p><ul className="cards">{reports.map(title=><li key={title}><b>{title}</b><div className="row"><button className="primary" onClick={()=>select(title)}>Open</button><button onClick={()=>excel(title)}>Excel</button><button onClick={()=>download(title)}>Download CSV</button></div></li>)}</ul></>
}

const guides={
 "L1 Kit":"Open New Sale, confirm the buyer details and select passes or a donation. Check My Sales before promising a booking. Only confirmed payments count.",
 "L2 Kit":"Review Pending Approvals, check the volunteer and college, then use My Team to review individual results. Team sales exclude your personal sales.",
 "Donor Kit":"Each 100 rupees contributes one donation unit. A donation receipt does not grant event entry or certify an 80G deduction.",
 "SC Main Deck":"Street Cause runs Run for a Cause 13. The event is planned for 28 February 2027. Venue confirmation is pending. Each pass costs 100 rupees.",
 "Open Libraries":"Use the approved campaign material when available. Confirm dates and venue with the organiser before sharing any event artwork."
}
export function Resources({l1,signed}:{l1:boolean,signed:boolean}){
 const [resource,choose]=useState("")
 const [url,link]=useState("")
 const [pending,wait]=useState(false)
 async function open(name:string){
  choose(name);link("")
  if(!signed)return
  wait(true)
  try{
   const res=await fetch("/api/resource?key="+name.toUpperCase().replaceAll(" ","_"))
   if(res.ok)link((await res.json()).url)
  }finally{wait(false)}
 }
 return <><div className="resource-grid">{Object.keys(guides).filter(r=>!l1||r!=="L2 Kit").map(r=><button key={r} disabled={pending} onClick={()=>open(r)}>{r}</button>)}</div>
 {resource&&<section><h2>{resource}</h2><p>Quick guide</p><p>{guides[resource]}</p>
 {url?<a className="button primary" target="_blank" rel="noopener noreferrer" href={url}>Open official resource</a>:<small>{pending?"Checking link...":signed?"Official link unavailable.":"Sign in for official links."}</small>}</section>}</>
}
