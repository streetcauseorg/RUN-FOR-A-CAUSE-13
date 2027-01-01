import {QR,money} from "./ui"

// Mock design. Replace this file's markup when the approved pass design arrives.
// The QR must keep holding only the ticket code, because check-in reads it.
export type PassData={id:string,name:string,units:number,used:number,event:string,venue:string,volunteer:string}
export function Pass({pass,ticket}:{pass:PassData,ticket:string}){
 const date=new Date(pass.event+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"})
 const rows=[["Date",date],["Venue",pass.venue],["Amount paid",money(pass.units)],["Booking number",pass.id],["Your volunteer",pass.volunteer]]
 return <section className="pass" aria-label="Event pass">
  <header><img src="/6.png" alt="Vision 2030"/><img src="/7.png" alt="RFC 13"/><img src="/8.png" alt="17 Years"/></header>
  <div className="pass-main"><small>Admit</small><strong>{pass.units}</strong><b>{pass.units===1?"person":"people"}</b><h2>{pass.name}</h2></div>
  <QR value={ticket}/>
  <p>{pass.used?pass.used+" entered · "+(pass.units-pass.used)+" remaining":"Show this QR at the gate"}</p>
  <dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  <footer>Mock design · Final design to follow</footer>
 </section>
}
