import {database} from "../../../lib/db.mjs"
import {health} from "../../../lib/watch.mjs"
// For an outside uptime monitor. 503 means the database or the scheduler has stopped.
export const dynamic="force-dynamic"
export async function GET(){
 let result={ok:false,database:"stopped",scheduler:"unknown"}
 try{result=await health(await database())}catch(e){console.error("Health check failed",e.code||e.message)}
 return Response.json(result,{status:result.ok?200:503,headers:{"Cache-Control":"no-store"}})
}
