import {NextRequest,after} from "next/server"
import {sendSoon} from "../../../lib/mail.mjs"
import {database} from "../../../lib/accounts.mjs"
import {sameOrigin} from "../../../lib/guard.mjs"
import {identity,check} from "../../../lib/portal.mjs"
import {importRows} from "../../../lib/import.mjs"
export const maxDuration=60
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return Response.json({error:"Access denied"},{status:403})
 const db=await database()
 try{
  const m=await identity(db,req.cookies.get("rfc_session")?.value||"")
  check(m?.level==="Admin"&&m.terms&&!m.mustChange)
  const form=await req.formData()
  const result=await importRows(db,m,form.get("sheet"),form.get("commit")==="yes")
  if(form.get("commit")==="yes")after(()=>sendSoon(20))
  return Response.json(result)
 }catch(e){return Response.json({error:/^(Required headers|Choose an Excel|Import up to)/.test(e.message)?e.message:"Import failed. Check the file, size and access."},{status:400})}
 finally{db.release()}
}
