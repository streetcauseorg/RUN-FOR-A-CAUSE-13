import {useState} from "react"

export async function request(body:object){
 const response=await fetch("/api/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
 if(response.status===429)throw Error("Too many wrong tries. Wait 10 minutes, or ask the Admin to reset your password.")
 if(response.status===409)throw Error("Your account is "+(await response.json()).level+". Choose that under Sign in as.")
 if(!response.ok)throw Error()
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
  }catch(e){set(e.message||(change?"Could not update the password. Check your current password. Your new password cannot be your mobile number.":"Check your email ID and password, or try again later. For your first sign-in, use your email ID."))}
  finally{wait(false)}
 }}>
 {!change&&<label className="field">Sign in as<select name="level" required defaultValue=""><option value="" disabled>Choose your level</option>{["L1","L2","L4","L6","L8","Admin"].map(l=><option key={l}>{l}</option>)}</select></label>}
 {!change&&<label className="field">Email ID or phone number<input name="login" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={200} autoComplete="username" required/></label>}
 <label className="field">{first?"First-time password (your mobile number)":change?"Current password":"Password"}<input name="password" type="password" required maxLength={200} autoComplete="current-password"/></label>
 {change&&["next","confirm"].map((name,i)=><label key={name} className="field">{i?"Repeat new password":"New password (8 characters minimum)"}<input type="password" name={name} autoComplete="new-password" required minLength={8} maxLength={200}/></label>)}
 <button disabled={busy} className="primary">{first?"Save new password":change?"Change Password":"Sign in"}</button><p role="status">{message}</p></form>
}
