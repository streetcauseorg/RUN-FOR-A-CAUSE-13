import {NextRequest,NextResponse} from "next/server"
import {identity,settings} from "../../../lib/portal.mjs"
import {database} from "../../../lib/accounts.mjs"
export async function GET(req:NextRequest){
 const db=await database()
 try{
  const user=await identity(db,req.cookies.get("rfc_session")?.value||"")
  if(!user?.terms)return new Response("Please sign in.",{status:401})
  const key=req.nextUrl.searchParams.get("key")
  if(!["L1_KIT","L2_KIT","DONOR_KIT","SC_MAIN_DECK","OPEN_LIBRARIES"].includes(key)||key==="L2_KIT"&&user.level==="L1")return new Response("Unavailable",{status:403})
  const url=(await settings(db))[key]||process.env["RFC_"+key]
  if(!url||!url.startsWith("https://"))return new Response("Official link pending.",{status:404})
  return NextResponse.json({url},{headers:{"Cache-Control":"no-store"}})
 }finally{db.release()}
}
