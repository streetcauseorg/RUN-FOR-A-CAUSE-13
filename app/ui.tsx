"use client"
import {useEffect,useState} from "react"
import QRCode from "qrcode"
export async function api(data?:any,query=""){
 const r=await fetch("/api/portal"+query,data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{cache:"no-store"})
 const result=await r.json().catch(()=>null)
 if(!r.ok||result===null)throw Error(result?.code?"Service reference: "+result.code:result?.error||"The server did not respond. Please try again later.")
 return result
}
export const money=(units:number)=>"₹"+(units*100).toLocaleString("en-IN")
export const time=(at:number)=>new Date(at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})
export function QR({value}:{value:string}){
 const [src,set]=useState("")
 useEffect(()=>{QRCode.toDataURL(value,{width:280,margin:2}).then(set)},[value])
 return src?<img className="code" src={src} alt="QR code"/>:null
}
export function Brand(){
 return <header className="brand"><img src="/6.png" alt="Vision 2030"/><img className="main-logo" src="/7.png" alt="RFC 13"/><img src="/8.png" alt="17 Years"/></header>
}
export function Field({label,name,type="text",value="",required=true}:{label:string,name:string,type?:string,value?:string,required?:boolean}){
 return <label className="field"><span>{label}</span><input name={name} type={type} defaultValue={value} required={required} pattern={type==="tel"?"[0-9]{10}":undefined} minLength={type==="password"?8:undefined} maxLength={200}/></label>
}
export const Applicant=({p})=><><h2>{p.name} · {p.level}</h2><p>{p.college} · {p.phone} · {p.email}</p>{p.address&&<p>{p.address}</p>}<p>{p.proof?<a href={"/api/proof?number="+p.number} target="_blank" rel="noreferrer">View ID proof</a>:"No ID proof"}</p></>
export function Contact({person=false,password=true}){
 return <><Field label="Full name" name="name"/><Field label="Phone number" name="phone" type="tel"/><Field label="Email" name="email" type="email"/>{person&&<><Field label="College" name="college"/>{password&&<Field label="Password (8 characters minimum)" type="password" name="password"/>}</>}</>
}
