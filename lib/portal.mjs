import {random,derive,account,firstPassword} from "./accounts.mjs"
import {all,one,run,transaction} from "./db.mjs"
import {paymentMode,testProviders} from "./razorpay.mjs"
export {all,one,run,transaction}
export function check(condition,message="Access denied"){
 if(!condition)throw new Error(message)
}
export async function log(db,actor,event,target){
 await run(db,"INSERT INTO rfc13.audit VALUES($1,$2,$3,$4)",Date.now(),actor,event,target)
}
// Lower priority numbers are sent first. Passes and receipts use 1.
export async function queue(db,email,subject,body,{priority=5,order=null}={}){
 if(email)await run(db,"INSERT INTO rfc13.mail(email,subject,body,priority,order_id,created) VALUES($1,$2,$3,$4,$5,$6)",email,subject,body,priority,order,Date.now())
}
export async function identity(db,token){
 const user=await account(db,token)
 if(!user)return null
 const m=await one(db,"SELECT * FROM rfc13.members WHERE id=$1 AND active=1",user.volunteer)
 // Hiding accepted terms keeps every page, report and action closed until the password is changed.
 return m?{...m,phone:user.phone,...(user.must_change?{mustChange:true,terms:null}:{})}:null
}
export async function settings(d){
 return Object.fromEntries((await all(d,"SELECT * FROM rfc13.settings")).map(x=>[x.key,x.value]))
}
export function contact(b){
 const clean=k=>String(b[k]??"").trim()
 const name=clean("name"),phone=clean("phone"),email=clean("email").toLowerCase(),college=clean("college")
 check(name.length>=2&&name.length<=80&&/^\d{10}$/.test(phone)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=200&&college.length<=120,"Check name, phone, email and college.")
 return {name,phone,email,college}
}
export function checkAddress(text){
 const address=String(text??"").trim()
 check(address.length>=5&&address.length<=300,"Enter an address of 5 to 300 characters.")
 return address
}
// The browser shrinks the photo and sends it as a JPEG.
function idPhoto(text){
 const photo=Buffer.from(typeof text==="string"&&text.length<=420000?text:"","base64")
 check(photo.length>100&&photo[0]===255&&photo[1]===216&&photo[2]===255,"Add a photo of your government ID.")
 return photo
}
// Only for the person who decides the request, and only while it waits. Every look is logged.
export async function proof(d,m,number){
 check(m?.terms&&m.level!=="L1")
 const row=await one(d,"SELECT i.application,i.photo FROM rfc13.id_proofs i JOIN rfc13.applications a ON a.number=i.application WHERE a.number=$1 AND a.status='Pending' AND (a.parent=$2 OR $3)",Number(number)||0,m.id,m.level==="Admin")
 check(row)
 await log(d,m.id,"Viewed ID proof",String(row.application))
 return row.photo
}
export const parents={L1:"L2",L2:"L4",L4:"L6",L6:"L8",L8:""}
export async function validParent(d,level,parent,joining=true){
 check(Object.hasOwn(parents,level)&& (level==="L8"?parent==="":(await one(d,"SELECT level FROM rfc13.members WHERE id=$1 AND active=1 FOR SHARE",parent))?.level===parents[level]),"Choose an active senior at the next level.")
 check(!joining||!["L6","L8"].includes(level)||!await one(d,"SELECT id FROM rfc13.members WHERE level=$1 AND active=1",level),"This level already has a volunteer.")
}
// Passwords are stored scrambled and cannot be read back, so the email says which one to use.
function approved(id,b){
 const password=b.mustChange===2?"Your mobile number. You will be asked to choose a new one.":b.mustChange?"The first-time password the Admin gives you. You will be asked to choose a new one.":"The one you chose when you registered."
 return `Dear ${b.name},

Congratulations! Your account has been fully approved in Street Cause.

Login Details
Level: ${b.level}
Email: ${b.email}
Password: ${password}
Volunteer number: ${id}
${process.env.RFC_BASE_URL?"Sign in: "+process.env.RFC_BASE_URL+"\n":""}
If you forget your password, contact the Admin and give your volunteer number.

Regards,
Street Cause`
}
export async function activate(d,b){
 const id="V"+String((await one(d,"SELECT nextval('rfc13.volunteer_id') AS next")).next).padStart(4,"0")
 await run(d,"INSERT INTO rfc13.members(id,name,level,parent,college,email,address,terms) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",id,b.name,b.level,b.parent,b.college,b.email,b.address||null,b.accepted||null)
 await run(d,"INSERT INTO rfc13.users(phone,volunteer,salt,digest,must_change) VALUES($1,$2,$3,$4,$5)",b.phone,id,b.salt,b.digest,b.mustChange||0)
 await queue(d,b.email,"Your Street Cause account is approved",approved(id,b))
 return id
}
export async function register(d,actor,b){
 const admin=actor?.level==="Admin"&&b.action==="add"
 check(admin||b.action==="register")
 const info=contact(b)
 check(info.college,"Enter the college.")
 const address=admin?"":checkAddress(b.address),photo=admin?null:idPhoto(b.proof)
 check(admin||b.accept,"Accept the terms and conditions.")
 const mobile=admin&&!b.password
 check(mobile||typeof b.password==="string"&&b.password.length>=8&&b.password.length<=200&&b.password!==info.phone,"Use a password of 8 to 200 characters that is not the mobile number.")
 const level=admin?b.level:String(b.level||"L1"),parent=String(b.parent||"")
 const salt=random(),login=mobile?firstPassword(info.phone):{salt,digest:await derive(b.password,salt),mustChange:admin?1:0}
 return await transaction(d,async()=>{
  await validParent(d,level,parent)
  check(!await one(d,"SELECT 1 FROM rfc13.users WHERE phone=$1",info.phone)&&!await one(d,"SELECT 1 FROM rfc13.members WHERE email=$1",info.email)&&!await one(d,"SELECT 1 FROM rfc13.applications WHERE status='Pending' AND (email=$1 OR phone=$2)",info.email,info.phone),"This registration cannot be added. Check for an existing account or request.")
  if(admin){
   const id=await activate(d,{...info,level,parent,...login})
   await log(d,actor.id,"Created",id)
   return "Account created · "+id
  }
  const key=(await one(d,"INSERT INTO rfc13.applications(name,phone,email,college,parent,salt,digest,created,level,address,accepted) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$8) RETURNING number",info.name,info.phone,info.email,info.college,parent||null,login.salt,login.digest,Date.now(),level,address)).number
  await run(d,"INSERT INTO rfc13.id_proofs VALUES($1,$2)",key,photo)
  const approver=await one(d,"SELECT email FROM rfc13.members WHERE id=$1 OR $1='' AND level='Admin' AND active=1 LIMIT 1",parent)
  await queue(d,approver?.email,"New "+level+" request","Open Pending Approvals to review request "+key+".")
  return "Request sent. "+(parent?"Your "+parents[level]:"The Admin")+" must approve it before you can sign in."
 })
}
// One approval is enough: the senior the person chose, or Admin. Only Admin can approve an L8.
export async function decide(d,actor,b){
 return await transaction(d,async()=>{
  check(actor.level!=="L1"&&["Approve","Reject"].includes(b.decision))
  const row=await one(d,"SELECT * FROM rfc13.applications WHERE number=$1 AND (parent=$2 OR $3) AND status='Pending' FOR UPDATE",b.number,actor.id,actor.level==="Admin")
  check(row,"This request is no longer pending.")
  const approve=b.decision==="Approve"
  if(approve)await validParent(d,row.level,row.parent||"")
  const id=approve?await activate(d,{...row,parent:row.parent||""}):""
  if(!approve)await queue(d,row.email,"RFC 13 registration","Your request was declined. Please contact "+(row.parent?"your "+parents[row.level]:"the Admin")+".")
  await run(d,"UPDATE rfc13.applications SET status=$1,salt=NULL,digest=NULL WHERE number=$2",approve?"Approved":"Rejected",row.number)
  await run(d,"DELETE FROM rfc13.id_proofs WHERE application=$1",row.number)
  await log(d,actor.id,b.decision,String(row.number))
  return approve?"Approved · "+id:"Request rejected"
 })
}
export async function summary(d,m,brief=false){
 const mode=paymentMode()
 let basic={}
 if(!brief){
  const config=await settings(d)
  basic={event:config.event||"2027-02-28",venue:config.venue||"To be confirmed",terms:config.terms||"",about:config.about||"",privacy:config.privacy||"",refunds:config.refunds||"",contact:config.contact||"",test:testProviders.includes(mode)}
 }
 if(!m)return {...basic,leaders:brief?[]:await all(d,"SELECT id,name,college,level FROM rfc13.members WHERE level IN ('L8','L6','L4','L2') AND active=1 ORDER BY name")}
 if(!m.terms)return {...basic,me:m}
 const counts=await one(d,`SELECT (SELECT name FROM rfc13.members WHERE id=$1) AS manager,
  (SELECT count(*)::int FROM rfc13.applications WHERE status='Pending' AND ($2 OR parent=$3)) AS pending,
  CASE WHEN $2 THEN (SELECT count(*)::int FROM rfc13.payment_issues) ELSE 0 END AS review`,m.parent,m.level==="Admin",m.id)
 return {...basic,...counts,me:m,mode}
}
