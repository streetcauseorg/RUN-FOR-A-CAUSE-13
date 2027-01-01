import {run} from "../../../lib/db.mjs"
import {NextRequest,NextResponse} from "next/server"
import {sameOrigin,visitor} from "../../../lib/guard.mjs"
import {account,database,authenticate,hash,findPhone} from "../../../lib/accounts.mjs"
const reply=(role=null as string|null,status=200)=>NextResponse.json({role},{status,headers:{"Cache-Control":"no-store"}})
export async function GET(req:NextRequest){
 const token=req.cookies.get("rfc_session")?.value
 if(!token)return reply()
 const db=await database()
 try{return reply((await account(db,token))?.volunteer??null)}finally{db.release()}
}
export async function POST(req:NextRequest){
 const origin=req.headers.get("origin")
 if(!sameOrigin(req)||req.headers.get("content-type")!=="application/json")return reply(null,403)
 const body=await req.json().catch(()=>null)
 if(!body)return reply(null,400)
 const token=req.cookies.get("rfc_session")?.value||""
 const db=await database()
 try{
  const opts={httpOnly:true,sameSite:"strict" as const,path:"/",secure:origin.startsWith("https:")}
  if(body.action==="logout"){
   await run(db,"DELETE FROM rfc13.sessions WHERE id=$1",hash(token))
   const res=reply()
   res.cookies.set("rfc_session","",{...opts,maxAge:0})
   return res
  }
  const change=body.action==="change"
  const login=body.login??body.phone
  const phone=change?(await account(db,token))?.phone:typeof login==="string"&&login.length<=200?await findPhone(db,login):null
  if(typeof phone!=="string"||!/^(\d{10}|[^\s@]+@[^\s@]+)$/.test(phone)||typeof body.password!=="string"||body.password.length>200||change&&(typeof body.next!=="string"||body.next.length<8||body.next.length>200||body.next===body.password||body.next===phone))return reply(null,400)
  const result=await authenticate(db,phone,body.password,change?body.next:null,!change&&login.includes("@"),visitor(req),change?"":String(body.level||""))
  if(result==="wait")return reply(null,429)
  if(!result)return reply(null,401)
  if(result.level)return NextResponse.json({role:null,level:result.level},{status:409,headers:{"Cache-Control":"no-store"}})
  const res=reply(result.role)
  res.cookies.set("rfc_session",result.token,{...opts,maxAge:28800})
  return res
 }finally{db.release()}
}
