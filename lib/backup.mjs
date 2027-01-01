// Saves every record to one compressed file, then reads the file back to check it.
// npm run db:backup            saves into the backups folder
// npm run db:backup -- D:\\rfc  saves into another folder, such as a second disk
import {createReadStream,createWriteStream} from "node:fs"
import {mkdir,readdir,rename,unlink} from "node:fs/promises"
import {once} from "node:events"
import {pipeline} from "node:stream/promises"
import {createGzip} from "node:zlib"
import path from "node:path"
import pg from "pg"
import {connectionOptions} from "./db.mjs"
import {tables,sequences,read} from "./backup-file.mjs"
const keepDays=30
const folder=path.resolve(process.argv[2]||"backups")
await mkdir(folder,{recursive:true})
const db=new pg.Client(connectionOptions(process.env.DIRECT_URL||process.env.DATABASE_URL))
await db.connect()
try{
 // One moment in time, however long the copy takes.
 await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
 const name="rfc13-"+new Date().toISOString().slice(0,19).replaceAll(":","-")+".jsonl.gz",file=path.join(folder,name),part=file+".part"
 const zip=createGzip(),saved=pipeline(zip,createWriteStream(part)),totals={}
 const write=async item=>{if(!zip.write(JSON.stringify(item)+"\n"))await Promise.race([once(zip,"drain"),saved])}
 for(const table of tables){
  totals[table]=0
  await db.query(`DECLARE rows NO SCROLL CURSOR FOR SELECT to_jsonb(t) AS row FROM rfc13.${table} t`)
  for(;;){
   const {rows}=await db.query("FETCH 2000 FROM rows")
   if(!rows.length)break
   await write({table,rows:rows.map(r=>r.row)})
   totals[table]+=rows.length
  }
  await db.query("CLOSE rows")
 }
 const numbers={}
 for(const s of sequences)numbers[s]=(await db.query(`SELECT last_value,is_called FROM rfc13.${s}`)).rows[0]
 await write({totals,numbers})
 zip.end();await saved
 await db.query("COMMIT")
 const check=await read(createReadStream(part),()=>{})
 if(JSON.stringify(check.totals)!==JSON.stringify(totals))throw Error("The saved file does not match the database.")
 await rename(part,file)
 for(const old of await readdir(folder)){
  const date=old.match(/^rfc13-(\d{4}-\d\d-\d\d)T[\d-]{8}\.jsonl\.gz$/)?.[1]
  if(date&&Date.now()-Date.parse(date)>(keepDays+1)*86400000)await unlink(path.join(folder,old))
 }
 console.log("Backup saved and checked:",file)
 console.log(totals.members+" people, "+totals.orders+" sales, "+totals.mail+" emails")
}finally{await db.end()}
