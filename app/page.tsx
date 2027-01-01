"use client"
import {useEffect,useState} from "react"
import {SheetImport} from "./import"
import {AccountForm,request} from "./account"
import {Resources} from "./extras"
import {api,Brand,Contact,Field,money,time,QR} from "./ui"
import {totals,rankings,descendants} from "./sales.mjs"

const info={about:"About us",contact:"Contact",pricing:"Pricing",terms:"Terms",privacy:"Privacy",refunds:"Refunds"}
const keys=["L1_KIT","L2_KIT","DONOR_KIT","SC_MAIN_DECK","OPEN_LIBRARIES"]
const levels=["L8","L6","L4","L2","L1"]
function Public({data,run,submit}){
 const [screen,set]=useState("login")
 useEffect(()=>{const key=location.pathname.slice(1);if(Object.hasOwn(info,key))set(key);else if(new URLSearchParams(location.search).get("reset"))set("reset")},[])
 return <><main className="wide entry"><div><small>STREET CAUSE · RFC 13</small><h1>Run for a Cause 13</h1><p>{data.event} · {data.venue}</p><p>Volunteer portal ? Test environment</p><a href="/demo">Explore the sample portal →</a></div>
 <section className="panel">
 {screen==="login"?<><h2>Volunteer login</h2><AccountForm done={()=>run()}/><div className="actions"><button onClick={()=>set("register")}>Register as a new L1</button><button onClick={()=>set("forgot")}>Forgot password</button>{data.setup&&<button className="primary" onClick={()=>set("setup")}>Set up administrator</button>}</div></>:screen==="forgot"?<><h2>Forgot password</h2><p>Contact the Admin and give your volunteer number, such as V0007. They will reset your password.</p><p>Then sign in with the first-time password they give you. You will be asked to choose a new one.</p></>:["setup","reset"].includes(screen)?<>
 <h2>{screen==="setup"?"Create local administrator":"Reset password"}</h2>
 <form className="stack" onSubmit={submit(screen,()=>{history.replaceState(null,"","/");set("login")})}>
 {screen!=="reset"?<Field label="Phone number" type="tel" name="phone"/>:<input name="token" type="hidden" value={new URLSearchParams(location.search).get("reset")||""}/>}
 {screen==="setup"&&<Field name="email" label="Administrator email" type="email"/>}
 <Field label="New password (8 characters minimum)" name="password" type="password"/>
 <button className="primary">{screen==="setup"?"Create administrator":"Save password"}</button></form></>:screen==="register"?<>
 <h2>L1 registration</h2>{data.leaders.length?<form className="stack" onSubmit={submit("register",()=>set("login"))}><Contact person/><label>Choose your L2<select required name="parent">{data.leaders.map(p=><option value={p.id} key={p.id}>{p.name} · {p.college}</option>)}</select></label><button className="primary">Send request</button></form>:<p>Registration opens when the organiser adds an L2 leader.</p>}</>:<>
 <h2>{info[screen]}</h2><p style={{whiteSpace:"pre-wrap"}}>{screen==="pricing"?"Passes cost ₹100 per person. Donations start at ₹100 in multiples of ₹100 and do not grant entry.":data[screen]||(screen==="about"?"Street Cause’s volunteer portal for Run for a Cause 13.":"The organiser has not published this page yet.")}</p></>}
 {screen!=="login"&&<button onClick={()=>{history.replaceState(null,"","/");set("login")}}>Back to login</button>}
 </section></main><div className="links">{Object.entries(info).map(([k,v])=><a key={k} href={"/"+k}>{v}</a>)}</div></>
}
function SaleForm({submit,open}){
 const [request,renew]=useState(()=>crypto.randomUUID())
 const [type,set]=useState("Pass"),[value,change]=useState("1")
 const pass=type==="Pass",units=Number(value)/(pass?1:100)
 return <form className="stack order" onChange={()=>renew(crypto.randomUUID())} onSubmit={submit("order",open)}><input type="hidden" name="request" value={request}/><h2>Buyer details</h2><Contact/>
 <label>What are they buying?<select name="type" value={type} onChange={e=>{set(e.target.value);change(e.target.value==="Pass"?"1":"100")}}><option>Pass</option><option>Donation</option></select></label>
 <label>{pass?"Number of passes":"Donation amount (₹)"}<input name="value" type="number" required min={pass?1:100} step={pass?1:100} value={value} onChange={e=>change(e.target.value)}/></label>
 <label>Payment method<select name="method"><option value="QR">Show a QR · 20 minutes</option><option value="Link">Send a link · 48 hours</option></select></label>
 <h2>{money(units)} · {units} units</h2><button className="primary">Continue to payment</button></form>
}
function Export({orders,people,global}){
 const [kind,set]=useState("All"),[start,from]=useState(""),[end,to]=useState("")
 const rows=orders.filter(r=>{
  const date=new Date((r.paid||r.created)+19800000).toISOString().slice(0,10)
  return (kind==="All"||kind===r.type)&&(!start||date>=start)&&(!end||date<=end)
 })
 function download(){
  location.assign("/api/export?"+new URLSearchParams({kind,start,end}))
 }
 return <><div className="row"><label>Report<select value={kind} onChange={e=>set(e.target.value)}>{["All","Pass","Donation",...(global?["Volunteers"]:[])].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>From<input type="date" value={start} onChange={e=>from(e.target.value)}/></label><label>Through<input type="date" value={end} onChange={e=>to(e.target.value)}/></label>
 <button className="primary" onClick={download}>Download Excel</button></div>
 {kind==="Volunteers"?<p>{people.length} volunteers</p>:<><h2>{money(totals(rows).units)} confirmed</h2><div className="table"><table><tbody>{rows.map(r=><tr key={r.id}><td>{time(r.created)}</td><td>{r.owner}</td><td>{r.type}</td><td>{money(r.units)}</td><td>{r.status}</td></tr>)}</tbody></table></div></>}</>
}
export default function Portal(){
 const [data,save]=useState<any>(),[page,set]=useState("Dashboard"),[notice,tell]=useState(""),[busy,wait]=useState(false)
 const [menu,toggle]=useState(false),[search,find]=useState(""),[id,select]=useState(""),[detail,show]=useState<any>(),[gate,scan]=useState<any>(),[code,token]=useState("")
 function go(label:string){set(label);toggle(false);tell("");find("");select("");show(null);scan(null);window.scrollTo(0,0)}
 async function load(){
  const result=await api()
  if(result.me?.id!==data?.me?.id)go("Dashboard")
  save(result)
  if(!result.me)go("Dashboard")
 }
 function retry(){
  tell("")
  load().catch(e=>tell(e.message||"Please try again later."))
 }
 useEffect(()=>{retry()},[])
 useEffect(()=>{
  if(!data?.me)return
  const timer=setInterval(()=>load().catch(()=>{}),20000)
  return ()=>clearInterval(timer)
 },[data?.me?.id])
 async function run(body?:any,done?:(result:any)=>void){
  if(busy)return
  wait(true);tell("")
  try{
   const result=body?await api(body):null
   await load()
   if(done)await done(result)
   if(typeof result==="string"&&body?.action!=="order")tell(result)
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 const submit=(action:string,done?:any)=>(e:any)=>{
  e.preventDefault()
  const form=e.currentTarget
  run({...Object.fromEntries(new FormData(form)),action},done||(()=>form.reset()))
 }
 const message=<div role="status" className="message">{busy?"Working...":notice}</div>
 if(!data)return <><Brand/><main className="narrow"><section className="panel"><h1>RFC 13</h1>{notice?<><h2>Volunteer portal unavailable</h2><p role="alert">{notice}</p><button className="primary" onClick={retry}>Try again</button><p>While you wait, you can explore the sample portal. It uses fictional records and cannot accept payments.</p><a className="button" href="/demo">Open demo</a></>:<p>Loading portal...</p>}</section></main></>
 const {me,people,orders,waiting}=data
 const logout=async()=>{await request({action:"logout"});location.replace("/")}
 if(!me)return <><Brand/>{message}<Public {...{data,run,submit}}/></>
 if(me.mustChange)return <><Brand/>{message}<main className="narrow"><h1>Reset password</h1><p>Hello {me.name}. Choose your own password to continue.</p><AccountForm change first done={()=>run()}/><button onClick={logout}>Logout</button></main></>
 if(!me.terms)return <><Brand/>{message}<main className="narrow"><h1>Volunteer terms</h1><p>{data.terms||"Test portal. Use fictional data only. Never collect money through personal accounts. Keep buyer details private."}</p><button className="primary" onClick={()=>run({action:"terms"})}>Accept terms and continue</button><button onClick={logout}>Logout</button></main></>
 const admin=me.level==="Admin",global=admin||["L6","L8"].includes(me.level)
 const user=people.find(p=>p.id===id)||me
 const team=descendants(people,user.id)
 const mine=orders.filter(o=>o.owner===user.id)
 const below=orders.filter(o=>team.has(o.owner))
 const total=totals(admin?orders:[...mine,...below])
 const pending=waiting.filter(p=>p.parent===me.id)
 const items=["Dashboard",...(admin?["Volunteers","Add volunteer","Import","Transactions","Needs review","Settings","Email queue","Audit log"]:["New Sale","My Sales",...(me.level!=="L1"?["My Team"]:[]),...(me.level==="L2"?["Pending Approvals"]:[]),...(["L4","L6","L8"].includes(me.level)?["Leaderboard"]:[]),"My ID Card","Resources"]),"Reports",...(admin||me.scanner?["Check-in"]:[]),"Change Password","Logout"]
 async function open(key){
  const result=await api({action:"detail",id:key})
  go("Sale details");show(result)
 }
 function sales(rows){
  return rows.length?<ul className="list">{rows.map(o=><li key={o.id}><button className="saleLine" onClick={()=>open(o.id).catch(e=>tell(e.message))}><span>{o.name}<small>{o.type} × {o.units} · {time(o.created)}</small></span><span>{money(o.units)}<small>{o.status}</small></span></button></li>)}</ul>:<p>No transactions yet.</p>
 }
 const matches=p=>(p.id+" "+p.name+" "+(p.college||"")).toLowerCase().includes(search.toLowerCase())
 function board(level:string,limit=Infinity){
  const ranked=rankings(people.map(p=>({...p,status:p.active?"Active":"Inactive"})),orders,user.id,level,limit)
  return <ol className="list">{ranked.filter(matches).map(p=><li key={p.id}><a href="#team" onClick={e=>{e.preventDefault();go("My Team");select(p.id)}}><span className="pos">{p.rank}</span><span className="grow">{p.name}<small>{p.level} · {p.college}</small></span><b>{p.units} units</b></a></li>)}</ol>
 }
 const next=levels[levels.indexOf(user.level)+1]
 const current=orders.find(o=>o.id===detail?.id)
 const filter=<input type="search" aria-label="Search" placeholder="Search by name or number" value={search} onChange={e=>find(e.target.value)}/>
 return <><div className="demo">Test portal · {me.name} · {me.level} · {data.mode}</div><Brand/>
 <div className="shell has-js"><nav><button className="menu-button" aria-expanded={menu} onClick={()=>toggle(!menu)}>Menu</button><ul className={menu?"open":""}>{items.map(item=><li key={item}><a aria-current={item===page?"page":undefined} href="#" onClick={e=>{e.preventDefault();item==="Logout"?logout():go(item)}}>{item}{item==="Pending Approvals"?" ("+pending.length+")":""}</a></li>)}</ul></nav>
 <main>{message}<h1>{page}</h1>
 {(page==="Dashboard"||page==="My Team")&&<div className="dash"><div>
 {id&&<button onClick={()=>select(user.parent===me.id?"":user.parent)}>← Back to team</button>}
 <section className="bib"><i/><i/><i/><i/><span>{user.id} · {user.name} · {user.level}</span><strong>{total.units}</strong><span>Total sales · {money(total.units)}</span></section>
 {!admin&&!id&&<button className="primary big" onClick={()=>go("New Sale")}>New Sale</button>}
 <section><h2>Sales</h2><div className="table"><table><thead><tr><th>Units</th><th>Passes</th><th>Donations</th><th>Total</th></tr></thead><tbody>
 {["Team","Individual","Total"].map((label,i)=>{
 const stats=[totals(below),totals(mine),total][i]
 return <tr key={label}><th>{label}</th><td>{stats.passes}</td><td>{stats.donations}</td><td>{stats.units}</td></tr>
 })}</tbody></table></div></section>
 {user.level!=="L1"&&<p>{people.filter(p=>p.active&&(admin||team.has(p.id))).length} active volunteers · {waiting.filter(p=>admin||p.parent===user.id||team.has(p.parent)).length} awaiting approval</p>}
 </div><div>
 {admin?<><h2>Organisation</h2><button onClick={()=>go("Add volunteer")}>Add volunteer</button> <button onClick={()=>go("Settings")}>Event settings</button></>:next&&<section><h2>{user.level==="L2"&&page==="Dashboard"?"Your top 10 L1s":"Direct team"}</h2>{page==="My Team"&&filter}{board(next,page==="Dashboard"&&user.level==="L2"?10:Infinity)}</section>}
 {!id?<section><h2>Latest sales</h2>{sales((admin?orders:mine).slice(0,5))}</section>:<p>{user.college} · Reports to {people.find(p=>p.id===user.parent)?.name}</p>}
 </div></div>}
 {page==="Leaderboard"&&<>{me.level==="L4"?<><h2>All L2s</h2>{board("L2")}<h2>Top 20 L1s</h2>{board("L1",20)}</>:<><h2>All L4s</h2>{board("L4")}<h2>Top 10 L2s</h2>{board("L2",10)}<h2>Top 50 L1s</h2>{board("L1",50)}</>}</>}
 {page==="New Sale"&&<SaleForm {...{submit,open}}/>}
 {["My Sales","Transactions"].includes(page)&&<>{filter}{sales((admin?orders:mine).filter(matches))}</>}
 {page==="Sale details"&&detail&&<section><h2>{detail.name} · {money(detail.units)}</h2><p>{detail.id} · {detail.method} · {current?.status}</p>
 {current?.status==="Pending"&&detail.url&&<>
 <p>Expires {time(detail.expires)} IST</p>
 {detail.method==="QR"&&detail.provider!=="sandbox"?<img className="code" src={detail.url} alt="Payment QR"/>:<>{detail.method==="QR"&&<QR value={new URL(detail.url,location.href).href}/>}<a className="button primary" target="_blank" rel="noopener" href={detail.url}>Open checkout</a> <button onClick={()=>navigator.clipboard.writeText(new URL(detail.url,location.href).href).then(()=>tell("Link copied"))}>Copy link</button></>}
 </>}
 {current?.status==="Paid"&&!detail.token&&<button onClick={()=>run({action:"detail",id:detail.id},show)}>Load document</button>}
 {current?.status==="Paid"&&detail.token&&<a className="button primary" href={"/checkout?ticket="+detail.token} target="_blank" rel="noopener">View {detail.type==="Pass"?"pass":"receipt"}</a>}
 <p><button onClick={()=>run({action:"detail",id:detail.id},show)}>Refresh status</button></p></section>}
 {page==="Pending Approvals"&&<>{!pending.length&&<p>No pending requests.</p>}{pending.map(p=><section key={p.number}><h2>{p.name}</h2><p>{p.college}</p>{["Approve","Reject"].map(decision=><button key={decision} disabled={busy} onClick={()=>run({action:"decide",decision,number:p.number})}>{decision}</button>)}</section>)}</>}
 {page==="My ID Card"&&<><section className="bib"><span>RFC 13 · Volunteer</span><strong>{me.id}</strong><span>{me.name} · {me.level}</span><span>{me.phone} · {me.college}</span>{data.manager&&<span>Reports to {data.manager}</span>}</section><button className="primary" onClick={()=>print()}>Print or save ID as PDF</button></>}
 {page==="Resources"&&<Resources signed l1={me.level==="L1"}/>}
 {page==="Reports"&&<Export {...{orders,people,global}}/>}
 {page==="Change Password"&&<AccountForm change/>}
 {page==="Volunteers"&&<>{filter}<ul className="cards">{people.filter(matches).map(p=><li key={p.id}><b>{p.name} · {p.level} · {p.id}</b><small>{p.college} · {p.parent}</small><div className="row"><button onClick={()=>{if(confirm((p.active?"Deactivate ":"Activate ")+p.name+"?"))run({action:"toggle",id:p.id})}}>{p.active?"Deactivate":"Activate"}</button><button onClick={()=>run({action:"scanner",id:p.id})}>{p.scanner?"Remove scanner":"Assign scanner"}</button><button disabled={busy} onClick={()=>{if(confirm("Reset the password for "+p.name+" ("+p.id+")? They will be signed out."))run({action:"resetPassword",id:p.id})}}>Reset password</button></div></li>)}</ul></>}
 {page==="Import"&&<SheetImport reload={load}/>}
 {page==="Add volunteer"&&<form className="order stack" onSubmit={submit("add")}><Contact person/><label>Level<select name="level">{levels.map(l=><option key={l}>{l}</option>)}</select></label><label>Reports to<select name="parent"><option value="">None (L8)</option>{people.filter(p=>p.active&&p.level!=="L1").map(p=><option value={p.id} key={p.id}>{p.level} · {p.name}</option>)}</select></label><button className="primary">Create account</button></form>}
 {page==="Settings"&&<form className="order stack" onSubmit={submit("settings",()=>{})}><Field label="Event date" name="event" type="date" value={data.event}/><Field label="Venue" name="venue" value={data.venue}/><Field label="First-time password (used when you reset a volunteer)" name="first_password" value={data.config.first_password} required={false}/>{Object.entries(info).filter(([k])=>k!=="pricing").map(([k,v])=><label key={k}>{v}<textarea name={k} defaultValue={data[k]}/></label>)}{keys.map(k=><Field key={k} name={k} type="url" label={k.replaceAll("_"," ")} value={data.config[k]} required={false}/>)}<button className="primary">Save settings</button></form>}
 {page==="Email queue"&&<ul className="cards">{data.mail.map(m=><li key={m.id}>{m.email} · {m.subject} · {m.state}{["Queued","Failed"].includes(m.state)&&<button onClick={()=>run({action:"send",id:m.id})}>Send email</button>}</li>)}</ul>}
 {page==="Needs review"&&<><p>Money that reached Razorpay but was not credited to a sale. Resolve these in the Razorpay dashboard. Sales cannot be marked as paid by hand.</p>{data.issues.length?<ul className="cards">{data.issues.map(x=><li key={x.payment}><b>{money(x.amount/10000)} · {x.reason}</b><small>{x.name} · {x.order_id}</small><small>{x.payment} · {time(x.created)}</small></li>)}</ul>:<p>Nothing needs review.</p>}</>}
 {page==="Audit log"&&data.audit.map((x,i)=><p key={i}>{time(x.at)} · {x.actor} · {x.event} · {x.target}</p>)}
 {page==="Check-in"&&<><form className="order stack" onSubmit={submit("lookup",scan)}><label>Pass code<input required name="code" value={code} onChange={e=>{scan(null);token(e.target.value)}}/></label><button>Check pass</button></form>
 {gate&&<form className="order stack" onSubmit={submit("admit",scan)}><h2>{gate.name}</h2><p>{gate.used} admitted · {gate.units-gate.used} remaining</p><input type="hidden" name="code" value={code}/><input required aria-label="People entering" name="count" type="number" min="1" max={gate.units-gate.used} defaultValue="1"/><button className="primary" disabled={busy||gate.units===gate.used}>Admit</button></form>}</>}
 </main></div></>
}
