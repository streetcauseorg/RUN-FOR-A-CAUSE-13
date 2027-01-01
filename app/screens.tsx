import {useEffect,useState} from "react"
import {api,money,time,QR} from "./ui"
import {useView,useList,Waiting} from "./live"

const Sales=({rows,go})=>rows.length?<ul className="list">{rows.map(o=><li key={o.id}><button className="saleLine" onClick={()=>go("My Sales",o.id)}><span>{o.name}<small>{o.type} × {o.units} · {o.id} · {time(o.created)}</small></span><span>{money(o.units)}<small>{o.status}</small></span></button></li>)}</ul>:<p>No transactions found.</p>
const Board=({rows,go})=>rows.length?<ol className="list">{rows.map(p=><li key={p.id}><a href={"/team/"+p.id} onClick={e=>{e.preventDefault();go("My Team",p.id)}}><span className="pos">{p.rank}</span><span className="grow">{p.name}<small>{p.level} · {p.college}</small></span><b>{p.units} units</b></a></li>)}</ol>:<p>Nobody found.</p>

export function Team({id,page,me,go}:any){
 const home=page==="Dashboard",list=useList(home?"dashboard":"team",{id}),data=list.data
 if(!data)return <Waiting {...list}/>
 const {user,own,team}=data,admin=me.level==="Admin"
 const row=s=>({...s,units:s.passes+s.donations}),all=row({passes:own.passes+team.passes,donations:own.donations+team.donations})
 return <div className="dash"><div>
 {id&&<button onClick={()=>user.parent===me.id||!user.parent?go(admin?"Dashboard":"My Team"):go("My Team",user.parent)}>← Back to team</button>}
 <section className="bib"><i/><i/><i/><i/><span>{user.id} · {user.name} · {user.level}</span><strong>{all.units}</strong><span>Total sales · {money(all.units)}</span></section>
 {!admin&&!id&&<button className="primary big" onClick={()=>go("New Sale")}>New Sale</button>}
 <section><h2>Sales</h2><div className="table"><table><thead><tr><th>Units</th><th>Passes</th><th>Donations</th><th>Total</th></tr></thead><tbody>
 {[["Team",row(team)],["Individual",row(own)],["Total",all]].map(([label,s]:any)=><tr key={label}><th>{label}</th><td>{s.passes}</td><td>{s.donations}</td><td>{s.units}</td></tr>)}</tbody></table></div></section>
 {user.level!=="L1"&&<p>{data.active} active volunteers · {data.waiting} awaiting approval</p>}
 </div><div>
 {admin&&!id&&<><h2>Organisation</h2><button onClick={()=>go("Add volunteer")}>Add volunteer</button> <button onClick={()=>go("Settings")}>Event settings</button></>}
 {data.board&&<section><h2>{user.level==="L2"&&home?"Your top 10 L1s":"Direct team"}</h2>{!home&&list.filter()}<Board rows={data.board.rows} go={go}/>{home?data.board.more&&<button onClick={()=>go("My Team")}>See the whole team</button>:list.pager}</section>}
 {home?<section><h2>Latest sales</h2><Sales rows={data.latest} go={go}/></section>:id&&<p>{user.college}{data.parentName&&" · Reports to "+data.parentName}</p>}
 </div></div>
}
export function Leaderboard({go}:any){
 const view=useView("leaderboard")
 if(!view.data)return <Waiting {...view}/>
 return view.data.map(b=><section key={b.title}><h2>{b.title}</h2><Board rows={b.rows} go={go}/></section>)
}
export function SaleList({go}:any){
 const list=useList("sales")
 return <>{list.filter("Search by buyer, phone, email or booking number")}{list.data?<Sales rows={list.data.rows} go={go}/>:<Waiting {...list}/>}{list.pager}</>
}
export function Sale({id,run,busy,tell}:any){
 const view=useView("sale",{id}),sale=view.data,pending=sale?.status==="Pending"
 // Opening a sale asks Razorpay once, in case a confirmation went missing.
 useEffect(()=>{api({action:"detail",id}).then(view.retry).catch(()=>{})},[id])
 useEffect(()=>{
  if(!pending)return
  const timer=setInterval(()=>{if(!document.hidden)view.retry()},10000)
  return ()=>clearInterval(timer)
 },[pending,id])
 if(!sale)return <Waiting {...view}/>
 const link=sale.url&&new URL(sale.url,location.href).href,what=sale.type==="Pass"?"pass":"receipt"
 return <section><h2>{sale.name} · {money(sale.units)}</h2><p>{sale.id} · {sale.method} · {sale.status}</p>
 {pending&&link&&<><p>Expires {time(sale.expires)} IST</p>
 {sale.method==="QR"&&sale.hosted?<img className="code" src={link} alt="Payment QR"/>:<>{sale.method==="QR"&&<QR value={link}/>}<a className="button primary" target="_blank" rel="noopener" href={sale.url}>Open checkout</a> <button onClick={()=>navigator.clipboard.writeText(link).then(()=>tell("Link copied"))}>Copy link</button></>}</>}
 {sale.status==="Paid"&&<><p>Paid {time(sale.paid)} IST · Payment ID {sale.payment}</p><a className="button primary" href={"/checkout?ticket="+sale.token} target="_blank" rel="noopener">View {what}</a>
 <p><button disabled={busy} onClick={()=>run({action:"resend",id})}>Resend {what} to buyer</button></p></>}
 <p><button disabled={busy} onClick={()=>run({action:"detail",id})}>Refresh status</button></p></section>
}
export function Requests({run,busy}:any){
 const list=useList("requests")
 if(!list.data)return <Waiting {...list}/>
 return <>{!list.data.rows.length&&<p>No pending requests.</p>}{list.data.rows.map(p=><section key={p.number}><h2>{p.name}</h2><p>{p.college}</p><div className="row">{["Approve","Reject"].map(decision=><button key={decision} disabled={busy} onClick={()=>run({action:"decide",decision,number:p.number})}>{decision}</button>)}</div></section>)}{list.pager}</>
}
export function Export({global}:any){
 const [kind,set]=useState("All"),[start,from]=useState(""),[end,to]=useState("")
 const list=useList("report",{kind,start,end}),data=list.data
 const change=use=>e=>{use(e.target.value);list.first()}
 return <><div className="row"><label>Report<select value={kind} onChange={change(set)}>{["All","Pass","Donation",...(global?["Volunteers"]:[])].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>From<input type="date" value={start} onChange={change(from)}/></label><label>Through<input type="date" value={end} onChange={change(to)}/></label>
 <button className="primary" onClick={()=>location.assign("/api/export?"+new URLSearchParams({kind,start,end}))}>Download Excel</button></div>
 {!data||list.error?<Waiting {...list}/>:data.people!==undefined?<p>{data.people} volunteers</p>:<><h2>{money(data.units)} confirmed</h2><p>{data.total} sales. The Excel file holds all of them.</p><div className="table"><table><tbody>{data.rows.map(r=><tr key={r.id}><td>{time(r.created)}</td><td>{r.owner}</td><td>{r.type}</td><td>{money(r.units)}</td><td>{r.status}</td></tr>)}</tbody></table></div>{list.pager}</>}</>
}
