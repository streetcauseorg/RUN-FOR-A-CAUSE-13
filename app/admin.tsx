import {useEffect,useState} from "react"
import {api,time} from "./ui"

const above={L1:"L2",L2:"L4",L4:"L6",L6:"L8"}
const Seniors=({people,level,skip,label,name="parent"}:any)=><label>{label}<select name={name} required defaultValue=""><option value="" disabled>Choose</option>{people.filter(p=>p.active&&p.level===level&&p.id!==skip).map(p=><option value={p.id} key={p.id}>{p.name} · {p.id}</option>)}</select></label>

export function Volunteers({people,run,busy}:any){
 const [search,find]=useState(""),[show,only]=useState("All"),[limit,more]=useState(50),[open,edit]=useState("")
 const names=new Map<string,string>(people.map(p=>[p.id,p.name]))
 const text=search.trim().toLowerCase()
 const list=people.filter(p=>(show==="All"||show==="Active"&&p.active||show==="Deactivated"&&!p.active||show==="Not signed in yet"&&p.active&&p.fresh)&&[p.id,p.name,p.college,p.email,p.phone].join(" ").toLowerCase().includes(text))
 const send=(action,id)=>e=>{e.preventDefault();run({...Object.fromEntries(new FormData(e.currentTarget)),action,id},()=>edit(""))}
 return <><input type="search" aria-label="Search" placeholder="Search by name, number, phone or email" value={search} onChange={e=>{find(e.target.value);more(50)}}/>
 <label>Show<select value={show} onChange={e=>{only(e.target.value);more(50)}}>{["All","Active","Deactivated","Not signed in yet"].map(s=><option key={s}>{s}</option>)}</select></label>
 <p>{list.length} volunteers</p>
 <ul className="cards">{list.slice(0,limit).map(p=><li key={p.id}><b>{p.name} · {p.level} · {p.id}</b><small>{p.college}{p.parent&&" · Reports to "+(names.get(p.parent)||"")+" ("+p.parent+")"}</small><small>{p.phone} · {p.email}</small>
 {!p.active?<small>Deactivated</small>:p.fresh&&<small>Has not chosen a password yet</small>}
 <div className="row"><button onClick={()=>edit(open===p.id?"":p.id)} aria-expanded={open===p.id}>{open===p.id?"Close":"Edit or move"}</button>
 <button disabled={busy} onClick={()=>{if(confirm((p.active?"Deactivate ":"Activate ")+p.name+"?"))run({action:"toggle",id:p.id})}}>{p.active?"Deactivate":"Activate"}</button>
 <button disabled={busy} onClick={()=>run({action:"scanner",id:p.id})}>{p.scanner?"Remove scanner":"Assign scanner"}</button>
 <button disabled={busy} onClick={()=>{if(confirm("Reset the password for "+p.name+" ("+p.id+")? They will be signed out, and their password will be their mobile number until they sign in and change it."))run({action:"resetPassword",id:p.id})}}>Reset password</button></div>
 {open===p.id&&<><form className="stack" onSubmit={send("edit",p.id)}><h2>Details</h2>
 <label>Full name<input name="name" required maxLength={80} defaultValue={p.name}/></label><label>Phone number<input name="phone" type="tel" required pattern="[0-9]{10}" defaultValue={p.phone}/></label>
 <label>Email<input name="email" type="email" required maxLength={200} defaultValue={p.email||""}/></label><label>College<input name="college" required maxLength={120} defaultValue={p.college||""}/></label>
 <button className="primary" disabled={busy}>Save details</button></form>
 {above[p.level]&&<form className="stack" onSubmit={send("move",p.id)}><h2>Move to another senior</h2><p>They keep their number, sales and own team.</p><Seniors people={people} level={above[p.level]} skip={p.parent} label="New senior"/><button disabled={busy}>Move</button></form>}
 {p.level!=="L1"&&<form className="stack" onSubmit={send("handover",p.id)}><h2>Hand over their team</h2><p>Moves everyone who reports to {p.name}, and waiting requests, to another {p.level}.</p><Seniors people={people} level={p.level} skip={p.id} label={"New "+p.level}/><button disabled={busy}>Hand over team</button></form>}</>}
 </li>)}</ul>{list.length>limit&&<button onClick={()=>more(limit+50)}>Show more</button>}</>
}

export function Approvals({waiting,people,run,busy}:any){
 const by=new Map<string,any>(people.map(p=>[p.id,p]))
 if(!waiting.length)return <p>No pending requests.</p>
 return waiting.map(p=>{
  const senior=by.get(p.parent)
  return <section key={p.number}><h2>{p.name}</h2><p>{p.college} · Chose {senior?.name} ({p.parent}){!senior?.active&&". This L2 is deactivated, so choose another before approving."}</p>
  <div className="row">{["Approve","Reject"].map(decision=><button key={decision} disabled={busy||decision==="Approve"&&!senior?.active} onClick={()=>run({action:"decide",decision,number:p.number})}>{decision}</button>)}</div>
  <form className="stack" onSubmit={e=>{e.preventDefault();run({action:"reassign",number:p.number,parent:new FormData(e.currentTarget).get("parent")})}}><Seniors people={people} level="L2" skip={p.parent} label="Give to another L2"/><button disabled={busy}>Give request</button></form></section>
 })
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
