import {NextRequest,after} from "next/server"
import {sendSoon} from "../../../lib/mail.mjs"
import {database} from "../../../lib/accounts.mjs"
import {identity,check} from "../../../lib/portal.mjs"
import {importRows} from "../../../lib/import.mjs"
export async function POST(req:NextRequest){
 const db=await database()
 try{
  const m=await identity(db,req.cookies.get("rfc_session")?.value||"")
  check(m?.level==="Admin"&&new URL(req.headers.get("origin")).host===req.headers.get("host"))
  const form=await req.formData()
  const result=await importRows(db,m,form.get("sheet"),form.get("commit")==="yes")
  if(form.get("commit")==="yes")after(()=>sendSoon(20))
  return Response.json(result)
 }catch(e){return Response.json({error:e.message?.startsWith("Required headers")?e.message:"Import failed. Check the file, size and access."},{status:400})}
 finally{db.release()}
}
