import {readFile} from "node:fs/promises"
import pg from "pg"
import {connectionOptions} from "./db.mjs"
const db=new pg.Client(connectionOptions(process.env.DIRECT_URL||process.env.DATABASE_URL))
await db.connect()
try{
 const sql=await readFile(new URL("../supabase/migrations/20261230000100_portal.sql",import.meta.url),"utf8")
 await db.query(sql)
 console.log("RFC 13 schema ready.")
}finally{await db.end()}
