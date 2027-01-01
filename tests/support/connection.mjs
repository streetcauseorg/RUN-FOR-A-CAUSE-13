// The server must survive losing a database connection, whether idle, in use or inside a transaction.
import {database,transaction} from "../../lib/db.mjs"
const drop=c=>c.connection.stream.destroy(new Error("dropped"))
const wait=()=>new Promise(r=>setTimeout(r,200))
const db=await database(),works=async()=>{if((await db.query("SELECT 1 AS n")).rows[0].n!==1)throw Error("No working connection")}
await works()
const idle=await globalThis.__rfcPool.connect();idle.release();drop(idle);await wait();await works()
const busy=await globalThis.__rfcPool.connect();drop(busy);await wait();busy.release();await works()
let failed=false
try{await transaction(db,async()=>{drop(db.held);await wait();await db.query("SELECT 1")})}catch{failed=true}
if(!failed||db.held)throw Error("A broken transaction was not reported")
await works();console.log("SURVIVED");process.exit(0)
