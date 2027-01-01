"use client"
import {useEffect,useState} from "react"
import {api,Brand,money,time} from "../ui"
import {Pass} from "../pass"
export default function Checkout(){
 const [r,set]=useState<any>(),[error,fail]=useState("")
 const [ticket,show]=useState("")
 async function load(){
  try{
   const params=new URLSearchParams(location.search)
   const data=await api(null,location.search)
   if(!params.get("ticket")&&!params.get("code"))throw Error("Missing booking reference.")
   if(data.token){location.replace("/checkout?ticket="+data.token);return}
   show(params.get("ticket")||"")
   set(data)
  }catch(e){fail(e.message)}
 }
 useEffect(()=>{load()},[])
 const isPass=ticket&&r?.type==="Pass"
 return <>{!isPass&&<Brand/>}<main className="narrow">
 {error?<p role="alert">{error}</p>:!r?<p>Loading booking...</p>:<>
 <h1>{ticket?r.type==="Pass"?"Group pass":"Donation receipt":"Test checkout"}</h1>
 {isPass?<Pass pass={r} ticket={ticket}/>:<section className="bib"><span>{r.name}</span><strong>{money(r.units)}</strong><span>{r.units} {r.type==="Pass"?"passes":"donation units"}</span>
 {ticket&&r.type==="Donation"&&<span>Thank you. No entry rights or 80G certification.</span>}
 {!ticket&&<span>{r.id} · {r.status}</span>}</section>}
 {ticket&&!isPass&&<dl className="details">{[["Receipt number",r.id],["Payment ID",r.payment],["Paid",time(r.paid)+" IST"],["Your volunteer",r.volunteer]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
 {(!ticket||r.test)&&<p>Test environment · No real payment or event entry.</p>}
 {ticket?<button className="primary" onClick={()=>print()}>Print or save PDF</button>:r.status==="Pending"&&<><p>Expires {time(r.expires)} IST</p><button className="primary" onClick={async()=>{try{await api({action:"simulate",code:new URLSearchParams(location.search).get("code")});await load()}catch(e){fail(e.message)}}}>Simulate buyer payment</button></>}
 </>}
 </main></>
}
