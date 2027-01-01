import pg from "pg"

// Anonymous statements work with the Supabase transaction pooler.
export function connectionOptions(url){
 if(!url)throw new Error("Set DATABASE_URL to the server-side Supabase PostgreSQL connection string.")
 const target=new URL(url)
 const local=["localhost","127.0.0.1","[::1]"].includes(target.hostname)
 for(const k of ["ssl","sslmode","sslcert","sslkey","sslrootcert"])target.searchParams.delete(k)
 return {
  connectionString:target.toString(),ssl:local?false:{rejectUnauthorized:true,...(process.env.SUPABASE_DB_CA?{ca:process.env.SUPABASE_DB_CA.replaceAll("\\n","\n")}:{})},
  max:3,idleTimeoutMillis:10000,connectionTimeoutMillis:10000,allowExitOnIdle:true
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
export async function database(){
 const pool=globalThis.__rfcPool??=createPool()
 return pool.connect()
}
export async function transaction(client,fn){
 await client.query("BEGIN")
 try{
  const result=await fn()
  await client.query("COMMIT")
  return result
 }catch(e){
  await client.query("ROLLBACK").catch(()=>{}) // keep the original error
  throw e
 }
}
export async function all(client,sql,...params){
 const {rows}=await client.query(sql,params)
 // Epoch milliseconds fit in JS safe integers. Do not coerce phone numbers or IDs.
 for(const row of rows)for(const k of ["at","created","expires","terms","paid","refunded","resent","sent","started","due"])
  if(typeof row[k]==="string")row[k]=Number(row[k])
 return rows
}
export async function one(client,sql,...params){
 return (await all(client,sql,...params))[0]
}
export async function run(client,sql,...params){
 return (await client.query(sql,params)).rowCount
}
