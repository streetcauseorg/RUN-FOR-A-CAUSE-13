"use client"
import {useEffect,useState} from "react"
import {usePathname} from "next/navigation"
import {SheetImport} from "./import"
import {AccountForm,request} from "./account"
import {Resources} from "./extras"
import {Volunteers,Approvals,MailQueue,AddVolunteer,Settings,Review,Audit} from "./admin"
import {Team,Leaderboard,SaleList,Sale,Requests,Export} from "./screens"
import {Version} from "./live"
import {addresses,info,find} from "./addresses.mjs"
import {api,Brand,Contact,Field,money} from "./ui"

const Info=({page,data})=><p style={{whiteSpace:"pre-wrap"}}>{page==="pricing"?"Passes cost ₹100 per person. Donations start at ₹100 in multiples of ₹100 and do not grant entry.":data[page]||(page==="about"?"Street Cause’s volunteer portal for Run for a Cause 13.":"The organiser has not published this page yet.")}</p>
function Public({data,run,submit,path,visit}){
 const token=new URLSearchParams(location.search).get("reset")||"",key=path.slice(1)
 const screen=Object.hasOwn(info,key)||["register","forgot-password"].includes(key)||key==="setup"&&data.setup?key:token?"reset":"login"
 const back=()=>visit("/")
 return <><main className="wide entry"><div><small>STREET CAUSE · RFC 13</small><h1>Run for a Cause 13</h1><p>{data.event} · {data.venue}</p><p>Volunteer portal{data.test&&" · Test environment"}</p>{data.test&&<a href="/demo">Explore the sample portal →</a>}</div>
 <section className="panel">
 {screen==="login"?<><h2>Volunteer login</h2><AccountForm done={()=>run()}/><div className="actions"><button onClick={()=>visit("/register")}>Register as a new L1</button><button onClick={()=>visit("/forgot-password")}>Forgot password</button>{data.setup&&<button className="primary" onClick={()=>visit("/setup")}>Set up administrator</button>}</div></>:screen==="forgot-password"?<><h2>Forgot password</h2><p>Contact the Admin and give your volunteer number, such as V0007. They will reset your password.</p><p>Then sign in with your email ID and the first-time password they tell you. You will be asked to choose a new one.</p></>:["setup","reset"].includes(screen)?<>
 <h2>{screen==="setup"?"Create local administrator":"Reset password"}</h2>
 <form className="stack" onSubmit={submit(screen,back)}>
 {screen!=="reset"?<Field label="Phone number" type="tel" name="phone"/>:<input name="token" type="hidden" value={token}/>}
 {screen==="setup"&&<Field name="email" label="Administrator email" type="email"/>}
 <Field label="New password (8 characters minimum)" name="password" type="password"/>
 <button className="primary">{screen==="setup"?"Create administrator":"Save password"}</button></form></>:screen==="register"?<>
 <h2>L1 registration</h2>{data.leaders.length?<form className="stack" onSubmit={submit("register",back)}><Contact person/><label>Choose your L2<select required name="parent">{data.leaders.map(p=><option value={p.id} key={p.id}>{p.name} · {p.college}</option>)}</select></label><button className="primary">Send request</button></form>:<p>Registration opens when the organiser adds an L2 leader.</p>}</>:<>
 <h2>{info[screen]}</h2><Info page={screen} data={data}/></>}
 {screen!=="login"&&<button onClick={back}>Back to login</button>}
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
function CheckIn({submit,busy}){
 const [gate,scan]=useState<any>(),[code,token]=useState("")
 return <><form className="order stack" onSubmit={submit("lookup",scan)}><label>Pass code<input required name="code" value={code} onChange={e=>{scan(null);token(e.target.value)}}/></label><button>Check pass</button></form>
 {gate&&<form className="order stack" onSubmit={submit("admit",scan)}><h2>{gate.name}</h2><p>{gate.used} admitted · {gate.units-gate.used} remaining</p><input type="hidden" name="code" value={code}/><input required aria-label="People entering" name="count" type="number" min="1" max={gate.units-gate.used} defaultValue="1"/><button className="primary" disabled={busy||gate.units===gate.used}>Admit</button></form>}</>
}
export default function Portal(){
 const [data,save]=useState<any>(),[notice,tell]=useState(""),[busy,wait]=useState(false),[menu,toggle]=useState(false),[version,bump]=useState(0)
 const path=usePathname(),{page,id,info:text}=find(path)
 function visit(address:string){if(address!==location.pathname+location.search)history.pushState(null,"",address);toggle(false);tell("");window.scrollTo(0,0)}
 const go=(label:string,id="")=>visit(addresses[label]+(id?"/"+encodeURIComponent(id):""))
 async function load(){save(await api())}
 // Once a minute, and only while someone is looking: who is signed in and what is waiting.
 async function refresh(){
  const result=await api(null,"?view=brief")
  if(result.me?.terms)save(old=>({...old,...result}))
  else await load()
  if(location.pathname==="/")bump(n=>n+1)
 }
 function retry(){
  tell("")
  load().catch(e=>tell(e.message||"Please try again later."))
 }
 useEffect(()=>{
  retry()
  const clear=()=>{tell("");toggle(false)}
  addEventListener("popstate",clear)
  return ()=>removeEventListener("popstate",clear)
 },[])
 useEffect(()=>{
  if(!data?.me?.terms)return
  let last=Date.now()
  const check=()=>{if(!document.hidden&&Date.now()-last>=59000){last=Date.now();refresh().catch(()=>{})}}
  const timer=setInterval(check,60000)
  document.addEventListener("visibilitychange",check)
  return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",check)}
 },[data?.me?.id,!!data?.me?.terms])
 async function run(body?:any,done?:(result:any)=>void){
  if(busy)return
  wait(true);tell("")
  try{
   const result=body?await api(body):null
   await load()
   bump(n=>n+1)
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
 const {me}=data
 const logout=async()=>{await request({action:"logout"});location.replace("/")}
 if(!me)return <><Brand/>{message}<Public {...{data,run,submit,path,visit}}/></>
 if(me.mustChange)return <><Brand/>{message}<main className="narrow"><h1>Reset password</h1><p>Hello {me.name}. Choose your own password to continue.</p><AccountForm change first done={()=>run()}/><button onClick={logout}>Logout</button></main></>
 if(!me.terms)return <><Brand/>{message}<main className="narrow"><h1>Volunteer terms</h1><p style={{whiteSpace:"pre-wrap"}}>{data.terms||(data.test?"Test portal. Use fictional data only. ":"")+"Never collect money through personal accounts. Keep buyer details private."}</p><button className="primary" onClick={()=>run({action:"terms"})}>Accept terms and continue</button><button onClick={logout}>Logout</button></main></>
 const admin=me.level==="Admin",global=admin||["L6","L8"].includes(me.level)
 const items=["Dashboard",...(admin?["Volunteers","Pending Approvals","Add volunteer","Import","Transactions","Needs review","Settings","Email queue","Audit log"]:["New Sale","My Sales",...(me.level!=="L1"?["My Team"]:[]),...(me.level==="L2"?["Pending Approvals"]:[]),...(["L4","L6","L8"].includes(me.level)?["Leaderboard"]:[]),"My ID Card","Resources"]),"Reports",...(admin||me.scanner?["Check-in"]:[]),"Change Password","Logout"]
 const open=text||items.includes(page)||page==="Sale details"||page==="My Team"&&id
 const count={"Pending Approvals":data.pending,"Needs review":data.review}
 const screens={
  "Dashboard":()=><Team {...{page,me,go}}/>,
  "My Team":()=><Team key={id} {...{id,page,me,go}}/>,
  "Leaderboard":()=><Leaderboard go={go}/>,
  "New Sale":()=><SaleForm submit={submit} open={key=>go("My Sales",key)}/>,
  "My Sales":()=><SaleList go={go}/>,
  "Transactions":()=><SaleList go={go}/>,
  "Sale details":()=><Sale key={id} {...{id,run,busy,tell}}/>,
  "Pending Approvals":()=>admin?<Approvals {...{run,busy}}/>:<Requests {...{run,busy}}/>,
  "My ID Card":()=><><section className="bib"><span>RFC 13 · Volunteer</span><strong>{me.id}</strong><span>{me.name} · {me.level}</span><span>{me.phone} · {me.college}</span>{data.manager&&<span>Reports to {data.manager}</span>}</section><button className="primary" onClick={()=>print()}>Print or save ID as PDF</button></>,
  "Resources":()=><Resources signed l1={me.level==="L1"}/>,
  "Reports":()=><Export global={global}/>,
  "Change Password":()=><AccountForm change/>,
  "Volunteers":()=><Volunteers {...{run,busy}}/>,
  "Import":()=><SheetImport reload={load}/>,
  "Add volunteer":()=><AddVolunteer submit={submit}/>,
  "Settings":()=><Settings data={data} submit={submit}/>,
  "Email queue":()=><MailQueue {...{run,busy}}/>,
  "Needs review":()=><Review/>,
  "Audit log":()=><Audit/>,
  "Check-in":()=><CheckIn {...{submit,busy}}/>
 }
 return <Version.Provider value={version}>{data.test&&<div className="demo">Test portal · {me.name} · {me.level} · {data.mode}</div>}<Brand/>
 <div className="shell has-js"><nav><button className="menu-button" aria-expanded={menu} onClick={()=>toggle(!menu)}>Menu</button><ul className={menu?"open":""}>{items.map(item=><li key={item}><a aria-current={item===page?"page":undefined} href={addresses[item]||"/"} onClick={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();item==="Logout"?logout():go(item)}}>{item}{item in count&&(item==="Pending Approvals"||count[item]>0)?" ("+count[item]+")":""}</a></li>)}</ul></nav>
 <main>{message}<h1>{open?page:"Page not available"}</h1>
 {!open?<><p>This page is not part of your account.</p><button onClick={()=>go("Dashboard")}>Go to Dashboard</button></>:text?<Info page={text} data={data}/>:screens[page]()}
 </main></div></Version.Provider>
}
