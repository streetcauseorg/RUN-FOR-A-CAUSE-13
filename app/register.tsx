import {useState} from "react"
import {Field} from "./ui"

// Used until the Admin writes the terms in Settings. One point on each line.
export const terms=data=>data.terms||`As a Street Cause member, I commit to selling the event passes.
Buyers pay online through this portal. I will never collect money through personal accounts.
I understand that the certificate for my work will be issued only if I meet my commitment.
I understand I will face serious legal consequences if I misuse funds or communicate incorrect information.
I will keep buyer details private.
I will abide by all the policies and confirm that I have gone through and agree with the constitution and bye-laws of Street Cause.`
export const Terms=({data})=><ul>{terms(data).split("\n").filter(t=>t.trim()).map((t,i)=><li key={i}>{t}</li>)}</ul>

// Redraws the photo as a small JPEG. This also removes hidden details such as the place it was taken.
async function shrink(file:File){
 const img=new Image(),url=URL.createObjectURL(file)
 try{
  img.src=url
  await img.decode()
  const canvas=document.createElement("canvas")
  for(let side=1600;side>=600;side-=250){
   const scale=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight))
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
   const pen=canvas.getContext("2d")
   pen.fillStyle="#fff";pen.fillRect(0,0,canvas.width,canvas.height);pen.drawImage(img,0,0,canvas.width,canvas.height)
   for(const quality of [.8,.6]){
    const photo=canvas.toDataURL("image/jpeg",quality)
    if(photo.length<=400000)return photo
   }
  }
  throw Error()
 }finally{URL.revokeObjectURL(url)}
}
function IdProof(){
 const [photo,set]=useState(""),[problem,tell]=useState("")
 async function choose(e){
  const input=e.target,file=input.files[0]
  set("");tell("")
  if(!file)return
  try{set(await shrink(file))}catch{input.value="";tell("This file could not be opened. Choose a JPG or PNG photo.")}
 }
 return <><label className="field"><span>Upload Govt. ID proof</span><input type="file" accept="image/*" required onChange={choose}/><small>A clear photo. If it is an Aadhaar card, cover the first 8 digits. Only the person approving you and the Admin can see it, and it is deleted once your request is decided.</small></label>
 {problem&&<p role="alert">{problem}</p>}{photo&&<img className="proof" src={photo} alt="Your ID proof"/>}<input type="hidden" name="proof" value={photo.split(",")[1]||""}/></>
}
const above={L1:"L2",L2:"L4",L4:"L6",L6:"L8"}
export function Register({data,submit,done}){
 const {leaders}=data
 const [level,set]=useState("L1"),senior=above[level],choices=leaders.filter(p=>p.level===senior)
 // There is one L8 and one L6.
 const filled=l=>["L8","L6"].includes(l)&&leaders.some(p=>p.level===l)
 const same=e=>{const f=e.currentTarget.form;f.confirm.setCustomValidity(f.confirm.value===f.password.value?"":"The passwords do not match.")}
 // A browser can quietly fill in someone else's saved name, so people see what will be sent.
 const send=submit("register",done)
 const review=e=>{
  const f=new FormData(e.currentTarget)
  if(confirm(`Please check your details.\n\nLevel: ${f.get("level")}\nName: ${f.get("name")}\nPhone: ${f.get("phone")}\nEmail: ${f.get("email")}\n\nAre these correct?`))send(e)
  else e.preventDefault()
 }
 return <form className="stack" autoComplete="off" onSubmit={review}>
 <label className="field"><span>Register as</span><select name="level" value={level} onChange={e=>set(e.target.value)}>{["L1","L2","L4","L6","L8"].map(l=><option key={l} value={l} disabled={filled(l)}>{l}{filled(l)?" (already filled)":""}</option>)}</select></label>
 {senior&&!choices.length?<><label className="field"><span>Select your {senior}</span><select disabled><option>No {senior} has been approved yet</option></select></label><p>{level} registration opens once an {senior} has registered and been approved.</p></>:<>
 <ul><li>{senior?"Your "+senior:"The Admin"} must approve your request before you can sign in.</li>{senior&&<li>Please select the correct {senior}.</li>}</ul>
 <Field label="Full name" name="name" fill="off"/>
 <div className="pair"><Field label="Phone number" name="phone" type="tel" fill="off"/><Field label="Email" name="email" type="email" fill="off"/></div>
 <Field label="College" name="college" fill="off"/>
 <label className="field"><span>Address</span><textarea name="address" autoComplete="off" required minLength={5} maxLength={300} rows={3}/></label>
 <IdProof/>
 <div className="pair">{[["password","Create password"],["confirm","Confirm password"]].map(([name,label])=><label className="field" key={name}><span>{label}</span><input name={name} type="password" required minLength={8} maxLength={200} autoComplete="new-password" onChange={same}/></label>)}</div>
 <small>At least 8 characters, and not your phone number.</small>
 {senior&&<label className="field"><span>Select your {senior}</span><select key={senior} required name="parent" defaultValue=""><option value="" disabled>Choose</option>{choices.map(p=><option value={p.id} key={p.id}>{p.name}{p.college&&" · "+p.college}</option>)}</select></label>}
 <div><h2>Terms &amp; Conditions</h2><Terms data={data}/></div>
 <label className="check"><input type="checkbox" name="accept" required/>I accept all the terms and conditions</label>
 <button className="primary">Submit</button></>}</form>
}
