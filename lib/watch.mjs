import {all,one,run,transaction} from "./db.mjs"
import {queue} from "./portal.mjs"

// The scheduler leaves a mark that lasts 10 minutes. /api/health reports when it is missing.
export async function heartbeat(d){
 await run(d,`INSERT INTO rfc13.limits VALUES('scheduler',1,$1) ON CONFLICT(key) DO UPDATE SET "until"=excluded."until"`,Date.now()+600000)
}
export async function tidy(d){
 const now=Date.now()
 await run(d,'DELETE FROM rfc13.limits WHERE "until"<=$1 AND key<>\'scheduler\'',now)
 await run(d,"DELETE FROM rfc13.sessions WHERE expires<=$1",now)
 await run(d,"DELETE FROM rfc13.problems WHERE hour<$1",now-90*86400000)
}
// Emails Admin about new problems, at most once an hour.
export async function alertAdmin(d){
 return await transaction(d,async()=>{
  const admin=await one(d,"SELECT email FROM rfc13.members WHERE level='Admin' AND active=1 AND email IS NOT NULL FOR UPDATE")
  const now=Date.now()
  if(!admin||await one(d,"SELECT 1 FROM rfc13.problems WHERE alerted>$1",now-3600000))return 0
  const rows=await all(d,"UPDATE rfc13.problems SET alerted=$1 WHERE alerted IS NULL RETURNING place,code,n",now)
  if(rows.length)await queue(d,admin.email,"RFC 13 portal needs attention",rows.map(r=>r.place+(r.code?" ("+r.code+")":"")+": "+r.n).join("\n")+"\n\nSign in and open Needs review.",{priority:1})
  return rows.length
 })
}
export async function health(d){
 const beat=await one(d,`SELECT 1 FROM rfc13.limits WHERE key='scheduler' AND "until">$1`,Date.now())
 const scheduler=!process.env.CRON_SECRET?"not set up":beat?"running":"late"
 return {ok:scheduler!=="late",database:"running",scheduler}
}
