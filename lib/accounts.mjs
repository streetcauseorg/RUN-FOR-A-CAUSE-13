import {database,transaction,one,run} from "./db.mjs"
export {database}
import {randomBytes,scrypt,timingSafeEqual,createHash} from "node:crypto"
import {promisify} from "node:util"
export const random=()=>randomBytes(32).toString("hex")
export const hash=s=>createHash("sha256").update(s).digest("hex")
export const derive=(password,salt)=>promisify(scrypt)(password,salt,64,{N:32768,maxmem:67108864})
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
export async function account(db,token){
 return await one(db,"SELECT users.* FROM rfc13.users JOIN rfc13.sessions USING(phone) WHERE id=$1 AND expires>$2",hash(token),Date.now())
}
export async function authenticate(db,phone,password,next){
 const now=Date.now()
 await run(db,"DELETE FROM rfc13.attempts WHERE until<=$1",now)
 if(await one(db,"SELECT 1 FROM rfc13.attempts WHERE phone=$1 AND n>=6",phone))return
 await run(db,"INSERT INTO rfc13.attempts VALUES($1,1,$2) ON CONFLICT(phone) DO UPDATE SET n=attempts.n+1",phone,now+600000)
 const user=await one(db,"SELECT * FROM rfc13.users WHERE phone=$1",phone)
 const computed=await derive(password,user?.salt||random())
 if(!user||!await one(db,"SELECT 1 FROM rfc13.members WHERE id=$1 AND active=1",user.volunteer)||!timingSafeEqual(computed,user.digest))return
 const salt=random(),digest=next?await derive(next,salt):null
 if(!await one(db,"SELECT 1 FROM rfc13.users WHERE phone=$1 AND salt=$2",phone,user.salt))return
 const token=random()
 return await transaction(db,async()=>{
  if(!await one(db,"SELECT 1 FROM rfc13.users WHERE phone=$1 AND salt=$2 FOR UPDATE",phone,user.salt))return
  await run(db,"DELETE FROM rfc13.attempts WHERE phone=$1",phone)
  await run(db,"DELETE FROM rfc13.sessions WHERE expires<=$1",now)
  if(next){
   await run(db,"DELETE FROM rfc13.resets WHERE phone=$1",phone)
   await run(db,"UPDATE rfc13.users SET salt=$1,digest=$2,must_change=0 WHERE phone=$3",salt,digest,phone)
   await run(db,"DELETE FROM rfc13.sessions WHERE phone=$1",phone)
  }
  await run(db,"INSERT INTO rfc13.sessions VALUES($1,$2,$3)",hash(token),phone,now+28800000)
  return {token,role:user.volunteer}
 })
}
