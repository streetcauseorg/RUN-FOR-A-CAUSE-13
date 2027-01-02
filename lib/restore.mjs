// Puts a backup into an EMPTY portal database. Run npm run db:migrate on it first.
// npm run db:restore -- backups\\rfc13-....jsonl.gz
import {createReadStream} from "node:fs"
import pg from "pg"
import {connectionOptions} from "./db.mjs"
import {read,tables,sequences} from "./backup-file.mjs"
if(!process.argv[2])throw Error("Give the backup file to restore.")
const db=new pg.Client(connectionOptions(process.env.DIRECT_URL||process.env.DATABASE_URL))
await db.connect()
try{
 await db.query("BEGIN")
 for(const t of tables)if((await db.query(`SELECT 1 FROM rfc13.${t} LIMIT 1`)).rowCount)throw Error("This database already holds records, so nothing was changed. Restore into an empty one.")
 const {totals,numbers}=await read(createReadStream(process.argv[2]),(table,rows)=>{
  // Only the columns the backup holds, so one made before a column was added still restores.
  const columns=Object.keys(rows[0]).map(c=>db.escapeIdentifier(c)).join(",")
  return db.query(`INSERT INTO rfc13.${table}(${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::rfc13.${table},$1::jsonb)`,[JSON.stringify(rows)])
 })
 for(const s of sequences)await db.query("SELECT setval($1::regclass,$2::bigint,$3)",["rfc13."+s,numbers[s].last_value,numbers[s].is_called])
 await db.query("COMMIT")
 console.log("Restored "+totals.members+" people and "+totals.orders+" sales.")
}catch(e){await db.query("ROLLBACK").catch(()=>{});throw e}finally{await db.end()}
