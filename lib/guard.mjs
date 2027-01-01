import {createHash} from "node:crypto"
import {all,one,run,database} from "./db.mjs"

// A missing or malformed origin is refused, never an error.
export function sameOrigin(req){
 try{return new URL(req.headers.get("origin")).host===req.headers.get("host")}catch{return false}
}
// An IPv6 home or phone owns a whole /64, so that is counted as one network.
export function network(ip){
 const v4=ip.match(/(\d{1,3}\.){3}\d{1,3}$/)
 if(v4)return v4[0]
 if(!ip.includes(":"))return "unknown"
 const [left,right]=ip.split("::").map(s=>s.split(":").filter(Boolean))
 const gap=right?Array(Math.max(0,8-left.length-right.length)).fill("0"):[]
 return [...left,...gap,...(right||[])].slice(0,4).map(x=>parseInt(x,16).toString(16)).join(":")
}
// Vercel sets x-real-ip itself and ignores one sent by the visitor.
// On other hosting, the last forwarded address is the one our own proxy added.
export function visitor(req){
 const list=(req.headers.get("x-forwarded-for")||"").split(",")
 const ip=process.env.VERCEL?req.headers.get("x-real-ip")||list[0]:list.at(-1)
 return createHash("sha256").update(network(ip.trim())).digest("hex").slice(0,24)
}
// Adds one to a counter that empties after ms, and returns the new count.
export async function count(d,key,ms){
 const now=Date.now()
 return (await one(d,`INSERT INTO rfc13.limits VALUES($1,1,$2) ON CONFLICT(key) DO UPDATE SET
  n=CASE WHEN limits."until"<=$3 THEN 1 ELSE limits.n+1 END,"until"=CASE WHEN limits."until"<=$3 THEN excluded."until" ELSE limits."until" END RETURNING n`,key,now+ms,now)).n
}
export async function counts(d,keys){
 return Object.fromEntries((await all(d,'SELECT key,n FROM rfc13.limits WHERE key=ANY($1) AND "until">$2',keys,Date.now())).map(r=>[r.key,r.n]))
}
// Generous, because a whole college can share one Wi-Fi address.
const perHour={register:60,forgot:10,reset:30}
export async function limitAction(d,action,who){
 if(await count(d,action+":"+who,3600000)>perHour[action])throw Error("Too many requests from this network. Wait a little, or use mobile data.")
}
// After an Admin reset or a new phone number, old failed sign-ins no longer count.
export async function forgive(d,phone){
 await run(d,"DELETE FROM rfc13.limits WHERE key=$1 OR starts_with(key,$2)","account:"+phone,"signin:"+phone+":")
}
// Records a problem for the Admin alert. Must never make things worse.
export async function problem(place,code="",d=null){
 try{
  await run(d||await database(),"INSERT INTO rfc13.problems(hour,place,code) VALUES($1,$2,$3) ON CONFLICT(hour,place,code) DO UPDATE SET n=problems.n+1",Math.floor(Date.now()/3600000)*3600000,place,String(code||"").slice(0,80))
 }catch(e){console.error("Problem not recorded",place,e.code||e.message)}
}
