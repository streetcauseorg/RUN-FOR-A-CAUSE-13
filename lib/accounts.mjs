import {database,transaction,one,run} from "./db.mjs"
import {count,counts,forgive} from "./guard.mjs"
import {setTimeout as sleep} from "node:timers/promises"
export {database}
import {randomBytes,scrypt,timingSafeEqual,createHash} from "node:crypto"
import {promisify} from "node:util"
export const random=()=>randomBytes(32).toString("hex")
export const hash=s=>createHash("sha256").update(s).digest("hex")
export const derive=(password,salt)=>promisify(scrypt)(password,salt,64,{N:32768,maxmem:67108864})
// The first-time password is the person's mobile number. It is stored beside that number,
// so slow hashing would protect nothing and would make large imports time out.
const quick=(text,salt)=>createHash("sha512").update(salt+text).digest()
export function firstPassword(phone){
 const salt=random()
 return {salt,digest:quick(phone,salt),mustChange:2}
}
// People sign in with an email or a phone number. Accounts are keyed by phone.
export async function findPhone(db,login){
 const key=login.trim().toLowerCase()
 if(!key.includes("@"))return key
 return (await one(db,"SELECT u.phone FROM rfc13.users u JOIN rfc13.members m ON m.id=u.volunteer WHERE m.email=$1",key))?.phone||key
}
export async function provision(phone,volunteer,password,email=null){
 if(!/^\d{10}$/.test(phone)||!["ADMIN","V0001","V0002","V0003","V0005","V0007"].includes(volunteer)||password.length<8||password.length>200)throw Error("Check phone, volunteer and password length")
 const salt=random(),digest=await derive(password,salt)
 const db=await database()
 try{
  const profiles={ADMIN:["Administrator","Admin",""],V0001:["Volunteer 001","L8",""],V0002:["Volunteer 002","L6","V0001"],V0003:["Volunteer 003","L4","V0002"],V0005:["Volunteer 005","L2","V0003"],V0007:["Volunteer 007","L1","V0005"]}
  await transaction(db,async()=>{
  await run(db,"INSERT INTO rfc13.users VALUES($1,$2,$3,$4)",phone,volunteer,salt,digest)
  await run(db,"INSERT INTO rfc13.members(id,name,level,parent,terms) VALUES($1,$2,$3,$4,$5)",volunteer,...profiles[volunteer],Date.now())
  // Keep the shared sequence ahead of fixed test IDs so a number is never issued twice.
  if(volunteer!=="ADMIN")await run(db,"SELECT setval('rfc13.volunteer_id',GREATEST($1::bigint,(SELECT last_value FROM rfc13.volunteer_id)))",Number(volunteer.slice(1)))
  if(email)await run(db,"UPDATE rfc13.members SET email=$1 WHERE id=$2",email,volunteer)
  })
 }finally{db.release()}
}
// For a locked-out Admin. Needs database access, so it only runs from the organiser's own computer.
export async function replaceAdminPassword(phone,password){
 if(password.length<8||password.length>200)throw Error("Use 8 to 200 characters.")
 const salt=random(),digest=await derive(password,salt),db=await database()
 try{
  return await transaction(db,async()=>{
   if(!await run(db,"UPDATE rfc13.users SET salt=$1,digest=$2,must_change=0 WHERE volunteer='ADMIN' AND phone=$3",salt,digest,phone))return false
   for(const table of ["sessions","resets"])await run(db,"DELETE FROM rfc13."+table+" WHERE phone=$1",phone)
   await forgive(db,phone)
   await run(db,"INSERT INTO rfc13.audit VALUES($1,'ADMIN','Password replaced from the command line','ADMIN')",Date.now())
   return true
  })
 }finally{db.release()}
}
export async function account(db,token){
 return await one(db,"SELECT users.* FROM rfc13.users JOIN rfc13.sessions USING(phone) WHERE id=$1 AND expires>$2",hash(token),Date.now())
}
const window=600000
// Six tries in 10 minutes for one account from one network, so a stranger elsewhere cannot lock the owner out.
// Guessing spread over many networks, or one network trying many accounts, is stopped too,
// except on a network where this person has signed in before.
export async function authenticate(db,phone,password,next,byEmail=false,from="",level=""){
 const now=Date.now(),here=from||"unknown"
 const near="signin:"+phone+":"+here,known="known:"+phone+":"+here,whole="account:"+phone,shared="network:"+here
 const tries=await count(db,near,window)
 if(tries>6)return "wait"
 const seen=await counts(db,[known,whole,shared])
 if(!seen[known]&&(seen[whole]>=30||seen[shared]>=200))return "wait"
 if(tries>2)await sleep(500*(tries-2))
 const result=await verify(db,phone,password,next,byEmail,now,level)
 if(result){
  await run(db,"DELETE FROM rfc13.limits WHERE key=$1",near)
  await count(db,known,30*86400000)
 }else for(const key of [whole,shared])await count(db,key,window)
 return result
}
async function verify(db,phone,password,next,byEmail,now,level){
 const user=await one(db,"SELECT * FROM rfc13.users WHERE phone=$1",phone)
 const slow=await derive(password,user?.salt||random())
 const first=user?.must_change===2,computed=first?quick(password,user.salt):slow
 // Knowing only a phone number must not be enough to open a new account.
 if(first&&!byEmail&&!next)return
 const member=user&&await one(db,"SELECT level FROM rfc13.members WHERE id=$1 AND active=1",user.volunteer)
 if(!member||!timingSafeEqual(computed,user.digest))return
 // The account decides the level. The choice on the login page must match it, and is corrected only after the right password.
 if(level&&level!==member.level)return {level:member.level}
 const salt=random(),digest=next?await derive(next,salt):null
 if(!await one(db,"SELECT 1 FROM rfc13.users WHERE phone=$1 AND salt=$2",phone,user.salt))return
 const token=random()
 return await transaction(db,async()=>{
  if(!await one(db,"SELECT 1 FROM rfc13.users WHERE phone=$1 AND salt=$2 FOR UPDATE",phone,user.salt))return
  if(next){
   await run(db,"DELETE FROM rfc13.resets WHERE phone=$1",phone)
   await run(db,"UPDATE rfc13.users SET salt=$1,digest=$2,must_change=0 WHERE phone=$3",salt,digest,phone)
   await run(db,"DELETE FROM rfc13.sessions WHERE phone=$1",phone)
  }
  await run(db,"INSERT INTO rfc13.sessions VALUES($1,$2,$3)",hash(token),phone,now+28800000)
  return {token,role:user.volunteer}
 })
}
