import pg from "pg"
import {supabaseCa} from "./supabase-ca.mjs"

// Anonymous statements work with the Supabase transaction pooler.
export function connectionOptions(url){
 if(!url)throw new Error("Set DATABASE_URL to the server-side Supabase PostgreSQL connection string.")
 const target=new URL(url)
 const local=["localhost","127.0.0.1","[::1]"].includes(target.hostname)
 for(const k of ["ssl","sslmode","sslcert","sslkey","sslrootcert"])target.searchParams.delete(k)
 const ca=process.env.SUPABASE_DB_CA?.replaceAll("\\n","\n")||(/\.supabase\.(com|co)$/.test(target.hostname)?supabaseCa:"")
 return {
  connectionString:target.toString(),ssl:local?false:{rejectUnauthorized:true,...(ca?{ca}:{})},
  max:8, // per running copy of the site. Supabase's pooler shares its own connections between copies
  idleTimeoutMillis:10000,connectionTimeoutMillis:10000,allowExitOnIdle:true
 }
}
// Without these handlers a dropped connection stops the whole server.
// The pool discards the broken connection and opens another when needed.
function createPool(){
 const pool=new pg.Pool(connectionOptions(process.env.DATABASE_URL||process.env.POSTGRES_URL))
 const lost=e=>console.error("Database connection lost",e.code||e.message)
 pool.on("error",lost)
 pool.on("connect",client=>client.on("error",lost))
 return pool
}
async function connect(){
 try{return await globalThis.__rfcPool.connect()}catch(e){e.code??="DB_UNREACHABLE";throw e}
}
// Each request gets one of these. A connection is taken only while a statement or a
// transaction runs, never while waiting for a password check, Razorpay or the mail server.
class Access{
 held=null
 async query(sql,params){
  if(this.held)return this.held.query(sql,params)
  const client=await connect()
  let broken
  try{return await client.query(sql,params)}catch(e){broken=!e.severity;throw e}finally{client.release(broken)}
 }
 release(){}
}
export async function database(){
 globalThis.__rfcPool??=createPool()
 return new Access()
}
// Statements inside fn must use the same db, one after another.
export async function transaction(db,fn){
 if(db.held)return fn()
 const client=db.held=await connect()
 let broken
 try{
  await client.query("BEGIN")
  const result=await fn()
  await client.query("COMMIT")
  return result
 }catch(e){
  await client.query("ROLLBACK").catch(()=>{broken=true}) // keep the original error
  throw e
 }finally{db.held=null;client.release(broken)}
}
export async function all(client,sql,...params){
 const {rows}=await client.query(sql,params)
 // Epoch milliseconds fit in JS safe integers. Do not coerce phone numbers or IDs.
 for(const row of rows)for(const k of ["at","created","expires","terms","paid","refunded","resent","sent","started","due","alerted","hour"])
  if(typeof row[k]==="string")row[k]=Number(row[k])
 return rows
}
export async function one(client,sql,...params){
 return (await all(client,sql,...params))[0]
}
export async function run(client,sql,...params){
 return (await client.query(sql,params)).rowCount
}
