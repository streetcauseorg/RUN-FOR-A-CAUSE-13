import {NextRequest} from "next/server"
import {database} from "../../../lib/accounts.mjs"
import {identity,proof} from "../../../lib/portal.mjs"
export async function GET(req:NextRequest){
 try{
  const d=await database()
  const photo=await proof(d,await identity(d,req.cookies.get("rfc_session")?.value||""),req.nextUrl.searchParams.get("number"))
  return new Response(new Uint8Array(photo),{headers:{"Content-Type":"image/jpeg","Content-Disposition":"inline","Cache-Control":"private, no-store"}})
 }catch{return new Response("This ID proof is not available.",{status:403})}
}
