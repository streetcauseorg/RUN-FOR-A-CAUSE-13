import {useEffect,useState} from "react"
import {api,money,time,Applicant,Contact,Field} from "./ui"
import {useView,useList,Waiting} from "./live"
import {info} from "./addresses.mjs"

const above={L1:"L2",L2:"L4",L4:"L6",L6:"L8"}
const Seniors=({people,level,skip,label,name="parent"}:any)=><label>{label}<select name={name} required defaultValue=""><option value="" disabled>Choose</option>{people.filter(p=>p.level===level&&p.id!==skip).map(p=><option value={p.id} key={p.id}>{p.name} · {p.id}</option>)}</select></label>

const levels=["L8","L6","L4","L2","L1"]
// Choosing a level decides who the senior can be.
function LevelAndSenior({people,now="",skip=""}:any){
 const [level,set]=useState("")
 return <><label>Level<select name="level" required value={level} onChange={e=>set(e.target.value)}><option value="" disabled>Choose</option>{levels.filter(l=>l!==now).map(l=><option key={l}>{l}</option>)}</select></label>
 {above[level]&&<Seniors key={level} people={people} level={above[level]} skip={skip} label={"Reports to ("+above[level]+")"}/>}</>
}
export function Volunteers({run,busy}:any){
 const [show,only]=useState("All"),[open,edit]=useState("")
 const list=useList("people",{show}),seniors=useView("seniors",{},!!open),people=seniors.data||[]
 const send=(action,id,ask="")=>e=>{e.preventDefault();if(!ask||confirm(ask))run({...Object.fromEntries(new FormData(e.currentTarget)),action,id},()=>edit(""))}
 return <>{list.filter("Search by name, number, phone or email")}
 <label>Show<select value={show} onChange={e=>{only(e.target.value);list.first()}}>{["All","Active","Deactivated","Not signed in yet"].map(s=><option key={s}>{s}</option>)}</select></label>
 {!list.data?<Waiting {...list}/>:<><p>{list.data.total} volunteers</p>
 <ul className="cards">{list.data.rows.map(p=><li key={p.id}><b>{p.name} · {p.level} · {p.id}</b><small>{p.college}{p.parent&&" · Reports to "+p.parentName+" ("+p.parent+")"}</small><small>{p.phone} · {p.email}</small>{p.address&&<small>{p.address}</small>}
 {!p.active?<small>Deactivated</small>:p.fresh&&<small>Has not chosen a password yet</small>}
 <div className="row"><button onClick={()=>edit(open===p.id?"":p.id)} aria-expanded={open===p.id}>{open===p.id?"Close":"Edit or move"}</button>
 <button disabled={busy} onClick={()=>{if(confirm((p.active?"Deactivate ":"Activate ")+p.name+"?"))run({action:"toggle",id:p.id})}}>{p.active?"Deactivate":"Activate"}</button>
 <button disabled={busy} onClick={()=>run({action:"scanner",id:p.id})}>{p.scanner?"Remove scanner":"Assign scanner"}</button>
 <button disabled={busy} onClick={()=>{if(confirm("Reset the password for "+p.name+" ("+p.id+")? They will be signed out, and their password will be their mobile number until they sign in and change it."))run({action:"resetPassword",id:p.id})}}>Reset password</button></div>
 {open===p.id&&<><form className="stack" onSubmit={send("edit",p.id)}><h2>Details</h2>
 <label>Full name<input name="name" required maxLength={80} defaultValue={p.name}/></label><label>Phone number<input name="phone" type="tel" required pattern="[0-9]{10}" defaultValue={p.phone}/></label>
 <label>Email<input name="email" type="email" required maxLength={200} defaultValue={p.email||""}/></label><label>College<input name="college" required maxLength={120} defaultValue={p.college||""}/></label>
 <label>Address<textarea name="address" maxLength={300} defaultValue={p.address||""}/></label>
 <button className="primary" disabled={busy}>Save details</button></form>
 {above[p.level]&&<form className="stack" onSubmit={send("move",p.id)}><h2>Move to another senior</h2><p>They keep their number, sales and own team.</p><Seniors people={people} level={above[p.level]} skip={p.parent} label="New senior"/><button disabled={busy}>Move</button></form>}
 <form className="stack" onSubmit={send("level",p.id,"Change the level of "+p.name+" ("+p.id+")?")}><h2>Change level</h2><p>They keep their number, password and own sales. Their sales will count for the new senior.{p.level!=="L1"&&" Hand over their team first."}</p><LevelAndSenior people={people} now={p.level} skip={p.id}/><button disabled={busy}>Change level</button></form>
 {p.level!=="L1"&&<form className="stack" onSubmit={send("handover",p.id)}><h2>Hand over their team</h2><p>Moves everyone who reports to {p.name}, and waiting requests, to another {p.level}.</p><Seniors people={people} level={p.level} skip={p.id} label={"New "+p.level}/><button disabled={busy}>Hand over team</button></form>}</>}
 </li>)}</ul></>}{list.pager}</>
}
export function AddVolunteer({submit}:any){
 const seniors=useView("seniors")
 if(!seniors.data)return <Waiting {...seniors}/>
 return <form className="order stack" onSubmit={submit("add")}><p>They sign in with their email ID. Their first-time password is their mobile number, and they must change it.</p><Contact person password={false}/><LevelAndSenior people={seniors.data}/><button className="primary">Create account</button></form>
}
export function Approvals({run,busy}:any){
 const list=useList("requests"),seniors=useView("seniors")
 if(!list.data||!seniors.data)return <Waiting error={list.error||seniors.error} retry={()=>{list.retry();seniors.retry()}}/>
 if(!list.data.rows.length)return <><p>No pending requests.</p>{list.pager}</>
 return <>{list.data.rows.map(p=><section key={p.number}><Applicant p={p}/><p>{p.parent?"Chose "+p.parentName+" ("+p.parent+")"+(p.parentActive?"":". This "+above[p.level]+" is deactivated, so choose another before approving."):"Only you can approve an L8."}</p>
  <div className="row">{["Approve","Reject"].map(decision=><button key={decision} disabled={busy||decision==="Approve"&&!!p.parent&&!p.parentActive} onClick={()=>run({action:"decide",decision,number:p.number})}>{decision}</button>)}</div>
  {p.parent&&<form className="stack" onSubmit={e=>{e.preventDefault();run({action:"reassign",number:p.number,parent:new FormData(e.currentTarget).get("parent")})}}><Seniors people={seniors.data} level={above[p.level]} skip={p.parent} label={"Give to another "+above[p.level]}/><button disabled={busy}>Give request</button></form>}</section>)}{list.pager}</>
}
export function Review(){
 const list=useList("review"),data=list.data
 if(!data)return <Waiting {...list}/>
 return <><h2>Payments</h2><p>Money that reached Razorpay but was not credited to a sale. Resolve these in the Razorpay dashboard. Sales cannot be marked as paid by hand.</p>
 {data.rows.length?<ul className="cards">{data.rows.map(x=><li key={x.payment}><b>{money(x.amount/10000)} · {x.reason}</b><small>{x.name} · {x.order_id}</small><small>{x.payment} · {time(x.created)}</small></li>)}</ul>:<p>Nothing needs review.</p>}{list.pager}
 <h2>Problems in the last 7 days</h2><p>The Admin is emailed about new ones, at most once an hour.</p>
 {data.problems.length?<ul className="list">{data.problems.map((x,i)=><li key={i}>{time(x.hour)} · {x.place}{x.code&&" · "+x.code} · {x.n} {x.n===1?"time":"times"}</li>)}</ul>:<p>None.</p>}</>
}
export function Audit(){
 const list=useList("audit")
 if(!list.data)return <Waiting {...list}/>
 return <>{list.data.rows.map((x,i)=><p key={i}>{time(x.at)} · {x.actor} · {x.event} · {x.target}</p>)}{list.pager}</>
}
const links=["L1_KIT","L2_KIT","DONOR_KIT","SC_MAIN_DECK","OPEN_LIBRARIES"]
export function Settings({data,submit}:any){
 const config=useView("config")
 if(!config.data)return <Waiting {...config}/>
 return <form className="order stack" onSubmit={submit("settings",()=>{})}><Field label="Event date" name="event" type="date" value={data.event}/><Field label="Venue" name="venue" value={data.venue}/>{Object.entries(info).filter(([k])=>k!=="pricing").map(([k,v]:any)=><label key={k}>{v}<textarea name={k} defaultValue={data[k]}/></label>)}{links.map(k=><Field key={k} name={k} type="url" label={k.replaceAll("_"," ")} value={config.data[k]} required={false}/>)}<button className="primary">Save settings</button></form>
}

export function MailQueue({run,busy}:any){
 const [state,only]=useState(""),[search,find]=useState(""),[page,turn]=useState(0),[data,save]=useState<any>(),[error,fail]=useState(""),[version,again]=useState(0)
 useEffect(()=>{
  let old=false
  const timer=setTimeout(()=>api({action:"mails",state,search,page}).then(r=>{if(!old){save(r);fail("")}}).catch(e=>{if(!old)fail(e.message)}),250)
  return ()=>{old=true;clearTimeout(timer)}
 },[state,search,page,version])
 const act=async body=>{await run(body);again(n=>n+1)}
 return <>{error&&<p role="alert">{error}</p>}{!data?<p>Loading emails...</p>:<>
 {!data.ready&&<p>Email is not set up yet, so nothing is being sent. Add the SMTP settings first.</p>}
 <div className="row"><label>Status<select value={state} onChange={e=>{only(e.target.value);turn(0)}}><option value="">All</option>{["Queued","Sending","Sent","Failed","Skipped"].map(s=><option key={s} value={s}>{s} ({data.counts[s]||0})</option>)}</select></label>
 <label>Search<input type="search" value={search} onChange={e=>{find(e.target.value);turn(0)}}/></label>{data.counts.Failed>0&&<button disabled={busy} onClick={()=>act({action:"retryMail"})}>Retry all failed</button>}</div>
 {data.rows.length?<ul className="cards">{data.rows.map(m=><li key={m.id}><b>{m.subject}</b><small>{m.email}</small><small>{m.state}{m.sent?" · "+time(m.sent):m.state==="Queued"&&m.tries?" · Tried "+m.tries+" times, next try "+time(m.due):""}</small>{m.error&&<small>{m.error}</small>}{["Queued","Failed"].includes(m.state)&&data.ready&&<div className="row"><button disabled={busy} onClick={()=>act({action:"send",id:m.id})}>Send now</button></div>}</li>)}</ul>:<p>No emails here.</p>}
 <div className="row">{page>0&&<button onClick={()=>turn(page-1)}>Newer</button>}{data.more&&<button onClick={()=>turn(page+1)}>Older</button>}</div></>}</>
}
