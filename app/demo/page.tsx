"use client"
import {useEffect,useState} from "react"
import {AccountForm,request} from "../account"
import {Reports,Resources} from "../extras"
import sample from "../sample.json"
import {descendants,totals,rankings,saleUnits,statusAt,settle} from "../sales.mjs"

type Sale=typeof sample.sales[number] & {expires?:number}
const roles=["V0007","V0005","V0003","V0002","V0001"]
const money=(n:number)=>"₹"+n.toLocaleString("en-IN")
const date=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"})
const person=(id:string)=>sample.people.find(p=>p.id===id)!
function Counts({rows,label}:{rows:Sale[],label:string}){
 const t=totals(rows)
 return <tr><th>{label}</th><td className="n">{t.passes}</td><td className="n">{t.donations}<small>{rows.filter(r=>r.type==="Donation"&&r.status==="Paid").length} donations</small></td><td className="n">{t.units}<small>{money(t.amount)}</small></td></tr>
}
function NewSale({create}:{create:(s:Sale)=>void}){
 const [type,setType]=useState("Pass")
 const [value,setValue]=useState("1")
 const pass=type==="Pass"
 const step=pass?1:100
 const valid=Number(value)>=step&&Number(value)%step===0&&Number.isSafeInteger(Number(value)*100)
 return <form className="order" onSubmit={e=>{
  e.preventDefault()
  if(!valid)return
  const data=new FormData(e.currentTarget)
  const method=String(data.get("method"))
  const now=Date.now()
  create({name:String(data.get("buyer")).trim(),id:"DEMO-"+(pass?"P":"D")+"-"+now,type,method,units:saleUnits(type,Number(value)),owner:"",status:"Pending",date:new Date(now).toISOString(),expires:now+(method==="QR"?20*60:48*3600)*1000})
 }}>
 <p>Use sample details only. No payment or email will be sent.</p>
 <h2>Buyer</h2>
 <label>Buyer’s name<input name="buyer" required pattern=".*\S.*" maxLength={80} defaultValue="Sample Buyer"/></label>
 <label>Buyer’s phone<input type="tel" required pattern="[0-9]{10}" title="Enter 10 digits" defaultValue="0000000000"/></label>
 <label>Buyer’s email<input type="email" required defaultValue="buyer@example.test"/></label>
 <label>What are they buying?<select value={type} onChange={e=>{setType(e.target.value);setValue(e.target.value==="Pass"?"1":"100")}}><option>Pass</option><option>Donation</option></select></label>
 <label>{pass?"Number of passes":"Donation amount (₹)"}<input type="number" value={value} required min={step} step={step} onChange={e=>setValue(e.target.value)}/></label>
 <label>How will they pay?<select name="method"><option value="QR">Show a QR · 20 minutes</option><option value="Link">Send a link · 48 hours</option></select></label>
 <h2 aria-live="polite">{valid?money(Number(value)*100/step)+" · "+Number(value)/step+" units":pass?"Enter a whole number of passes":"Enter a multiple of ₹100"}</h2>
 <button className="primary big" disabled={!valid}>Continue to payment</button>
 </form>
}

export default function Portal(){
 const [signed,sign]=useState(false)
 const [ready,setReady]=useState(false)
 function enter(id:string){
  update(sample.sales);decide({});switchRole(id);sign(true);go("Dashboard",id)
 }
 useEffect(()=>{
  fetch("/api/account",{cache:"no-store"}).then(r=>r.json()).then(({role})=>{if(role)location.replace("/")}).catch(()=>{}).finally(()=>setReady(true))
 },[])
 useEffect(()=>{
  if(!signed)return
  const check=()=>fetch("/api/account",{cache:"no-store"}).then(r=>r.json()).then(data=>{if(data.role!==role){sign(false);go("Logout")}}).catch(()=>{})
  const timer=setInterval(check,60000)
  return ()=>clearInterval(timer)
 },[signed])
 async function logout(){
  if(signed)try{await request({action:"logout"})}catch{alert("Sign out failed. Please retry.");return}
  sign(false);update(sample.sales);decide({});go("Logout")
 }
 const [role,switchRole]=useState("V0005")
 const [profile,setProfile]=useState(role)
 const [page,setPage]=useState("Dashboard")
 const [open,toggle]=useState(false)
 const [rows,update]=useState<Sale[]>(sample.sales)
 const [selected,select]=useState("")
 const [filter,setFilter]=useState("All")
 const [now,clock]=useState(0)
 const [decisions,decide]=useState<Record<string,string>>({})
 const user=person(role), current=person(profile)
 const team=descendants(sample.people,profile)
 const mine=rows.filter(r=>r.owner===profile)
 const others=rows.filter(r=>team.has(r.owner))
 const all=[...mine,...others]
 const total=totals(all)
 const waiting=sample.people.filter(p=>p.status==="Waiting for approval"&&!decisions[p.name])
 const pending=waiting.filter(p=>p.parent===role)
 const pendingCount=waiting.filter(p=>p.parent===profile||team.has(p.parent)).length
 const senior=["L4","L6","L8"].includes(user.level)
 const children=sample.people.filter(p=>p.id&&p.parent===profile&&p.status==="Active")
 const sale=rows.find(r=>r.id===selected)
 const status=sale&&statusAt(sale,now)
 const menu=["Dashboard","New Sale","My Sales",...(user.level==="L1"?[]:["My Team"]),...(user.level==="L2"?["Pending Approvals"]:[]),...(senior?["Leaderboard"]:[]),"My ID Card","Resources","Reports","Change Password","Logout"]
 useEffect(()=>{
  if(!rows.some(r=>r.status==="Pending"))return
  const timer=setInterval(()=>clock(Date.now()),1000)
  return ()=>clearInterval(timer)
 },[rows])
 function go(next:string,id=role){
  setPage(next);setProfile(id);toggle(false);setFilter("All");clock(Date.now());window.scrollTo(0,0)
 }
 function history(list:Sale[]){
  return list.length?<ul className="list">{list.map(r=><li key={r.id}><a href="#sale" onClick={e=>{e.preventDefault();select(r.id);go("Sale details")}}>
  <span className="grow"><b>{r.name}</b><small>{r.type} × {r.units} · {date(r.date)}</small></span><span className="end"><b>{money(r.units*100)}</b><span className={"badge "+statusAt(r,now).toLowerCase()}>{statusAt(r,now)}</span></span></a></li>)}</ul>:<p>No sales to show yet.</p>
 }
 function reportingLine(id:string){
  const p=person(id)
  if(!["L1","L2"].includes(p.level))return ""
  const manager=person(p.parent)
  const line=[manager]
  if(p.level==="L1")line.push(person(manager.parent))
  return line.map(m=>m.level+" "+m.name).join(" ? ")
 }
 function board(level:string,limit?:number){
  const entries=rankings(sample.people,rows,profile,level,limit)
  return <ol className="list">{entries.map(p=><li key={p.id}>
   <a href="#team" onClick={e=>{e.preventDefault();go("My Team",p.id)}}>
    <span className="pos">{p.rank}</span>
    <span className="grow"><b>{p.name}</b><small>{reportingLine(p.id)}</small><small>{p.college}</small></span>
    <span className="end"><b>{p.units}</b><small>units</small></span>
   </a>
  </li>)}</ol>
 }
 const dash=page==="Dashboard"
 if(!ready)return <main className="narrow">Loading portal...</main>
 if(page==="Logout")return <main className="narrow"><h1>Volunteer login</h1><AccountForm done={()=>location.assign("/")}/><button onClick={()=>{switchRole("V0005");go("Dashboard","V0005")}}>Start a new demo</button></main>
 const card="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="500" height="700"><rect width="500" height="700" rx="28" fill="#0c2444"/><g text-anchor="middle" font-family="Arial" fill="#fff"><text x="250" y="120" font-size="32" fill="#ffc72c">RFC 13</text><text x="250" y="300" font-size="64">${user.id}</text><text x="250" y="370" font-size="32">${user.name}</text><text x="250" y="435" font-size="30">${user.level}</text><text x="250" y="630" font-size="20" fill="#ffc72c">SAMPLE ? NOT VALID FOR ENTRY</text></g></svg>`)
 const global=["L6","L8"].includes(user.level)
 return <>
 {signed?<div className="demo">Signed in as {user.name} - Sample transactions only</div>:<div className="demo"><span>Demo with made-up people. No real payments.</span><label>View as <select aria-label="Demo volunteer" value={role} onChange={e=>{switchRole(e.target.value);go("Dashboard",e.target.value)}}>{roles.map(id=><option key={id} value={id}>{person(id).level} · {person(id).name}</option>)}</select></label><button onClick={()=>location.assign("/")}>Sign in</button></div>}
 <header className="brand"><img src="/6.png" alt="Vision 2030"/><img className="main-logo" src="/7.png" alt="RFC 13"/><img src="/8.png" alt="17 Years"/></header>
 <div className="shell has-js"><nav><button className="menu-button" aria-expanded={open} onClick={()=>toggle(!open)}>Menu</button>
 <ul className={open?"open":""}>{menu.map(m=><li key={m}><a href="#" aria-current={page===m?"page":undefined} onClick={e=>{e.preventDefault();if(m==="Logout")void logout();else go(m)}}>{m}{m==="Pending Approvals"&&pending.length?" ("+pending.length+")":""}</a></li>)}</ul></nav>
 <main><h1>{page}</h1>
 {(dash||page==="My Team")&&<div className="dash"><div>
 {profile!==role&&<p><button onClick={()=>go("My Team",current.parent)}>← {person(current.parent).name}</button></p>}
 <section className="bib"><i/><i/><i/><i/><span>{profile} · {current.name} · {current.level}</span><strong>{total.units}</strong><span>Total sales · {money(total.amount)}</span></section>
 {dash&&<button className="primary big" onClick={()=>go("New Sale")}>New Sale</button>}
 <section><h2>Sales</h2><div className="table count-table"><table><thead><tr><th>Units</th><th className="n">Passes</th><th className="n">Donations</th><th className="n">Total</th></tr></thead>
 <tbody>{team.size>0&&<Counts rows={others} label="Total team sales"/>}<Counts rows={mine} label="Individual sales"/></tbody>
 {team.size>0&&<tfoot><Counts rows={all} label="Total sales"/></tfoot>}</table></div></section>
 {team.size>0&&<section><h2>People in your team</h2><dl className="stats heads">{["L6","L4","L2","L1"].map(level=>{
 const n=sample.people.filter(p=>team.has(p.id)&&p.level===level&&p.status==="Active").length
 return n?<div key={level}><dt>{level}s</dt><dd>{n}</dd></div>:null
 })}</dl>{pendingCount>0&&<p>{pendingCount} waiting for approval</p>}</section>}
 </div><div>
 {children.length>0&&<section><h2>{dash&&current.level==="L2"?"Your top 10 L1s":"Direct team"}</h2>
 {board(children[0].level,dash&&current.level==="L2"?10:undefined)}</section>}
 {dash?<section><h2>Your latest sales</h2>{history(mine.slice(0,5))}</section>:<p>{current.name} · {current.college}</p>}
 </div></div>}
 {page==="Leaderboard"&&senior&&<>
 {user.level==="L4"?<>
 <section><h2>All L2s</h2>{board("L2")}</section>
 <section><h2>Top 20 L1s</h2>{board("L1",20)}</section>
 </>:<>
 <section><h2>All L4s</h2>{board("L4")}</section>
 <section><h2>Top 10 L2s</h2>{board("L2",10)}</section>
 <section><h2>Top 50 L1s</h2>{board("L1",50)}</section>
 </>}
 </>}
 {page==="My Sales"&&<><select aria-label="Status" value={filter} onChange={e=>setFilter(e.target.value)}>{["All","Paid","Pending","Expired","Refunded"].map(f=><option key={f}>{f}</option>)}</select>{history(mine.filter(r=>filter==="All"||statusAt(r,now)===filter))}</>}
 {page==="New Sale"&&<NewSale create={s=>{update(prev=>[{...s,owner:role},...prev]);select(s.id);go("Sale details")}}/>}
 {page==="Sale details"&&sale&&<section><h2>{sale.name} · {money(sale.units*100)}</h2><p>{sale.type} × {sale.units} · {sale.method} · {status}</p>
 {status==="Pending"&&<><p>Demo only · {Math.ceil((sale.expires!-now)/60000)} minutes remaining</p><button className="primary" onClick={()=>update(prev=>settle(prev,sale.id,Date.now()))}>Simulate buyer payment</button></>}
 {status==="Paid"&&<section className="bib"><strong>{sale.type==="Pass"?sale.units:money(sale.units*100)}</strong>{sale.type==="Pass"?"Group pass · 28 February 2027 · Venue pending":"Thank you for your donation · No entry or 80G certificate"}<span>{sale.name} · {sale.id}</span><span>Volunteer · {user.name}</span><small>Sample only · Invalid for entry</small></section>}
 <p><button onClick={()=>go("My Sales")}>Back to My Sales</button></p></section>}
 {page==="Pending Approvals"&&<>{pending.map(p=><section key={p.name}><h2>{p.name}</h2><p>{p.college}</p>{["Approve","Reject"].map(action=><button key={action} onClick={()=>decide({...decisions,[p.name]:action})}>{action}</button>)}</section>)}{!pending.length&&<p>No pending requests.</p>}<small>Demo decisions only. Accounts remain unchanged.</small></>}
 {page==="My ID Card"&&<><img className="card-image" src={card} alt={"RFC 13 ID card for "+user.name} width="500" height="700"/><p><a className="button primary" href={card} download={"RFC13-"+user.id+".svg"}>Download ID card</a></p></>}
 {page==="Resources"&&<Resources signed={signed} l1={user.level==="L1"}/>}
 {page==="Reports"&&<Reports key={role} global={global} sales={global?rows:all} now={now}/>}
 {page==="Change Password"&&(signed?<AccountForm change/>:<><p>Sign in to change your password.</p><button onClick={()=>location.assign("/")}>Sign in</button></>)}
 <small>Sample data · Changes reset on refresh</small></main></div></>
}

