// The server must survive losing a database connection, both idle and in use.
import {database} from "../../lib/db.mjs"
const drop=c=>c.connection.stream.destroy(new Error("dropped"))
const wait=()=>new Promise(r=>setTimeout(r,200))
const idle=await database();idle.release();drop(idle);await wait()
const busy=await database();drop(busy);await wait();busy.release()
const next=await database()
if((await next.query("SELECT 1 AS n")).rows[0].n!==1)throw Error("No working connection")
next.release();console.log("SURVIVED");process.exit(0)
