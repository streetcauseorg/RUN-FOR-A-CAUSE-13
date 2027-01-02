import {firstPassword} from "./accounts.mjs"
import {forgive} from "./guard.mjs"
import {check,checkAddress,contact,transaction,one,run,log,validParent} from "./portal.mjs"

const person=async(d,id)=>{
 const row=await one(d,"SELECT m.*,u.phone,u.must_change FROM rfc13.members m JOIN rfc13.users u ON u.volunteer=m.id WHERE m.id=$1 AND m.level!='Admin' FOR UPDATE",String(id))
 check(row,"Volunteer not found.")
 return row
}
export async function edit(d,m,b){
 const info=contact(b)
 check(info.college,"Enter the college.")
 return await transaction(d,async()=>{
  const old=await person(d,b.id)
  // People added by Admin or an import may have no address.
  info.address=b.address===undefined?old.address||"":b.address.trim()&&checkAddress(b.address)
  check(!await one(d,"SELECT 1 FROM rfc13.users u JOIN rfc13.members x ON x.id=u.volunteer WHERE x.id!=$1 AND (u.phone=$2 OR x.email=$3)",old.id,info.phone,info.email)
   &&!await one(d,"SELECT 1 FROM rfc13.applications WHERE status='Pending' AND (phone=$1 OR email=$2)",info.phone,info.email),"Another volunteer or request already uses this phone or email.")
  await run(d,"UPDATE rfc13.members SET name=$1,email=$2,college=$3,address=$4 WHERE id=$5",info.name,info.email,info.college,info.address||null,old.id)
  if(info.phone!==old.phone){
   for(const table of ["sessions","resets"])await run(d,"DELETE FROM rfc13."+table+" WHERE phone=$1",old.phone)
   await forgive(d,old.phone)
   await run(d,"UPDATE rfc13.users SET phone=$1 WHERE volunteer=$2",info.phone,old.id)
   // Their first-time password is their mobile number, so it follows the new one.
   if(old.must_change===2){
    const first=firstPassword(info.phone)
    await run(d,"UPDATE rfc13.users SET salt=$1,digest=$2 WHERE volunteer=$3",first.salt,first.digest,old.id)
   }
  }
  const changed=["name","phone","email","college","address"].filter(k=>(old[k]||"")!==info[k])
  if(changed.length)await log(d,m.id,"Edited "+changed.join(", "),old.id)
  return changed.length?"Saved "+old.id:"Nothing changed"
 })
}
// The volunteer keeps their number, sales and own team.
export async function move(d,m,b){
 return await transaction(d,async()=>{
  const row=await person(d,b.id),parent=String(b.parent||"")
  check(row.level!=="L8","The L8 has no senior.")
  check(parent!==row.parent,"They already report to this senior.")
  await validParent(d,row.level,parent,false)
  await run(d,"UPDATE rfc13.members SET parent=$1 WHERE id=$2",parent,row.id)
  await log(d,m.id,"Moved from "+row.parent+" to "+parent,row.id)
  return row.id+" now reports to "+parent
 })
}
// Promotes or demotes one person. Their number, password and own sales stay with them,
// and those sales count for the new senior. A team must be handed over first, because it would no longer fit.
export async function relevel(d,m,b){
 return await transaction(d,async()=>{
  const row=await person(d,b.id),level=String(b.level||""),parent=String(b.parent||"")
  check(level!==row.level,"They are already "+row.level+".")
  check(!await one(d,"SELECT 1 FROM rfc13.members WHERE parent=$1",row.id)&&!await one(d,"SELECT 1 FROM rfc13.applications WHERE parent=$1 AND status='Pending'",row.id),"Hand over their team and waiting requests first.")
  await validParent(d,level,parent,!!row.active)
  await run(d,"UPDATE rfc13.members SET level=$1,parent=$2 WHERE id=$3",level,parent,row.id)
  await log(d,m.id,"Level changed from "+row.level+" to "+level+(parent?", reports to "+parent:""),row.id)
  return row.id+" is now "+level
 })
}
// Hands everyone who reports to one person, and their waiting requests, to another at the same level.
export async function handover(d,m,b){
 return await transaction(d,async()=>{
  const from=await person(d,b.id),to=await person(d,b.parent)
  check(from.id!==to.id&&from.level===to.level&&to.active,"Choose another active volunteer at the same level.")
  const people=await run(d,"UPDATE rfc13.members SET parent=$1 WHERE parent=$2",to.id,from.id)
  const requests=await run(d,"UPDATE rfc13.applications SET parent=$1 WHERE parent=$2 AND status='Pending'",to.id,from.id)
  check(people+requests,"Nobody reports to "+from.id+".")
  await log(d,m.id,"Team handed to "+to.id,from.id)
  return people+" people and "+requests+" requests moved to "+to.id
 })
}
export async function toggle(d,m,b){
 return await transaction(d,async()=>{
  const row=await person(d,b.id)
  check(row.active||!["L8","L6"].includes(row.level)||!await one(d,"SELECT 1 FROM rfc13.members WHERE level=$1 AND active=1",row.level),"Another "+row.level+" is already active. Deactivate them first.")
  await run(d,"UPDATE rfc13.members SET active=1-active WHERE id=$1",row.id)
  await run(d,"DELETE FROM rfc13.sessions WHERE phone=$1",row.phone)
  await log(d,m.id,row.active?"Deactivated":"Activated",row.id)
  return row.id+(row.active?" deactivated":" activated")
 })
}
export async function reassign(d,m,b){
 return await transaction(d,async()=>{
  const row=await one(d,"SELECT level FROM rfc13.applications WHERE number=$1 AND status='Pending' FOR UPDATE",Number(b.number)||0)
  check(row,"This request is no longer pending.")
  check(row.level!=="L8","Only the Admin decides on an L8 request.")
  await validParent(d,row.level,String(b.parent||""),false)
  check(await run(d,"UPDATE rfc13.applications SET parent=$1 WHERE number=$2 AND status='Pending'",b.parent,Number(b.number)||0),"This request is no longer pending.")
  await log(d,m.id,"Request given to "+b.parent,String(b.number))
  return "Request moved to "+b.parent
 })
}
