import {NextRequest} from "next/server"
import {PassThrough,Readable} from "node:stream"
import {database} from "../../../lib/accounts.mjs"
import {identity,check} from "../../../lib/portal.mjs"
import {workbook} from "../../../lib/export.mjs"
import {reportScope} from "../../../lib/views.mjs"
import {problem} from "../../../lib/guard.mjs"
export const maxDuration=60
// Sent as it is written: a full report can pass Vercel's 4.5 MB limit for replies sent in one piece.
export async function GET(req:NextRequest){
 try{
  const d=await database()
  const m=await identity(d,req.cookies.get("rfc_session")?.value||"")
  const params=Object.fromEntries(req.nextUrl.searchParams)
  check(m?.terms)
  reportScope(m,params)
  const out=new PassThrough()
  out.on("error",()=>{}) // the download was cancelled
  workbook(d,m,params,out).catch(async e=>{
   if(out.destroyed)return
   console.error("Report failed",e.code||e.message)
   out.destroy(e)
   await problem("Report failed",e.code||e.message)
  })
  return new Response(Readable.toWeb(out) as ReadableStream,{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":"attachment; filename=RFC13-"+params.kind+".xlsx","Cache-Control":"no-store"}})
 }catch{return new Response("Unable to export this report.",{status:403})}
}
