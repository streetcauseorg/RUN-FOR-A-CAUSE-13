import {readFile,readdir} from "node:fs/promises"
import pg from "pg"
import {connectionOptions} from "./db.mjs"
const db=new pg.Client(connectionOptions(process.env.DIRECT_URL||process.env.DATABASE_URL))
await db.connect()
try{
 // Every migration must be safe to run again. They run in file name order.
 const folder=new URL("../supabase/migrations/",import.meta.url)
 for(const name of (await readdir(folder)).filter(f=>f.endsWith(".sql")).sort())await db.query(await readFile(new URL(name,folder),"utf8"))
 console.log("RFC 13 schema ready.")
}finally{await db.end()}
