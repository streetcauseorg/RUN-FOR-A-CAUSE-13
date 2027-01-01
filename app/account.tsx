import {useState} from "react"

export async function request(body:object){
 const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
 if(!response.ok)throw Error("Account request failed")
 return (await response.json()).role
}
export function AccountForm({change=false,first=false,done}:{change?:boolean,first?:boolean,done?:(role:string)=>void}){
 const [message,set]=useState("")
 const [busy,wait]=useState(false)
 return <form className="stack" onSubmit={async e=>{
  e.preventDefault()
  const form=e.currentTarget
  const data=Object.fromEntries(new FormData(form))
  if(change&&data.next!==data.confirm)return set("The new passwords do not match.")
  if(change&&data.password===data.next)return set("Choose a different password.")
  wait(true)
  try{
   const role=await request({...data,action:change?"change":"login"})
   form.reset()
   if(change)set("Password updated. Other sessions have been signed out.")
   done?.(role)
  }catch{set(change?"Could not update the password. Check your current password or sign in again.":"Check your phone and password or try again later.")}
  finally{wait(false)}
 }}>
 {!change&&<label className="field">Phone number<input name="phone" type="tel" pattern="[0-9]{10}" autoComplete="username" required/></label>}
 <label className="field">{first?"First-time password":change?"Current password":"Password"}<input name="password" type="password" required maxLength={200} autoComplete="current-password"/></label>
 {change&&["next","confirm"].map((name,i)=><label key={name} className="field">{i?"Repeat new password":"New password (8 characters minimum)"}<input type="password" name={name} autoComplete="new-password" required minLength={8} maxLength={200}/></label>)}
 <button disabled={busy} className="primary">{first?"Save new password":change?"Change Password":"Sign in"}</button><p role="status">{message}</p></form>
}
