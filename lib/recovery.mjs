import {hash,random,derive,firstPassword} from "./accounts.mjs"
import {one,run,transaction,queue,check,log} from "./portal.mjs"
import {forgive} from "./guard.mjs"
export async function forgot(d,phone){
 const notice="If the account is eligible, a reset email will be queued."
 const row=await one(d,"SELECT m.id,m.email FROM rfc13.members m JOIN rfc13.users u ON m.id=u.volunteer WHERE u.phone=$1 AND m.active=1",String(phone))
 if(!row?.email)return notice
 const now=Date.now()
 if(await one(d,"SELECT 1 FROM rfc13.resets WHERE phone=$1 AND expires>$2",phone,now+1500000))return notice
 const token=random()
 await run(d,"INSERT INTO rfc13.resets VALUES($1,$2,$3) ON CONFLICT(phone) DO UPDATE SET token=excluded.token,expires=excluded.expires",phone,hash(token),now+1800000)
 await queue(d,row.email,"RFC 13 password reset","Reset your password within 30 minutes: "+(process.env.RFC_BASE_URL||"http://127.0.0.1:3014")+"/?reset="+token)
 return notice
}
// Admin puts a volunteer back on their mobile number as password. They must replace it at the next sign-in.
export async function adminReset(d,m,id){
 check(m.level==="Admin")
 return await transaction(d,async()=>{
  const user=await one(d,"SELECT u.phone,m.email FROM rfc13.users u JOIN rfc13.members m ON m.id=u.volunteer WHERE m.id=$1 AND m.level!='Admin' FOR UPDATE OF u",String(id))
  check(user,"Volunteer not found.")
  check(user.email,"This volunteer has no email ID to sign in with.")
  const {salt,digest,mustChange}=firstPassword(user.phone)
  await run(d,"UPDATE rfc13.users SET salt=$1,digest=$2,must_change=$3 WHERE phone=$4",salt,digest,mustChange,user.phone)
  for(const table of ["sessions","resets"])await run(d,"DELETE FROM rfc13."+table+" WHERE phone=$1",user.phone)
  await forgive(d,user.phone)
  await log(d,m.id,"Password reset",id)
  return "Password reset for "+id+". Ask them to sign in with their email ID. The password is their mobile number."
 })
}
export async function reset(d,b){
 check(typeof b.password==="string"&&b.password.length>=8&&b.password.length<=200,"Use 8 to 200 characters.")
 const key=hash(String(b.token))
 const row=await one(d,"SELECT phone FROM rfc13.resets WHERE token=$1 AND expires>$2",key,Date.now())
 check(row,"Reset link is invalid or expired.")
 check(b.password!==row.phone,"Your mobile number cannot be your password.")
 const salt=random(),digest=await derive(b.password,salt)
 return await transaction(d,async()=>{
  check(await run(d,"DELETE FROM rfc13.resets WHERE token=$1 AND expires>$2",key,Date.now())===1)
  await run(d,"UPDATE rfc13.users SET salt=$1,digest=$2,must_change=0 WHERE phone=$3",salt,digest,row.phone)
  await run(d,"DELETE FROM rfc13.sessions WHERE phone=$1",row.phone)
  return "Password changed. Sign in again."
 })
}
