import {createInterface} from "node:readline"
import {createGunzip} from "node:zlib"
// In an order that satisfies every link between tables. Sign-in sessions, reset links and
// attempt counters are left out: after a restore, people simply sign in again. So are ID photos.
export const tables=["members","users","applications","orders","refunds","payment_issues","mail","settings","audit","problems"]
export const sequences=["volunteer_id","pass_number","donation_number","applications_number_seq","mail_id_seq"]
// Calls use(table,rows) for each batch and returns the closing record. Fails if the file is cut short.
export async function read(stream,use){
 const found=Object.fromEntries(tables.map(t=>[t,0]))
 const unzip=stream.on("error",e=>unzip.destroy(e)).pipe(createGunzip())
 let end
 for await(const line of createInterface({input:unzip,crlfDelay:Infinity})){
  const item=JSON.parse(line)
  if(item.totals){end=item;continue}
  if(!tables.includes(item.table))throw Error("Unknown table in the backup.")
  found[item.table]+=item.rows.length
  await use(item.table,item.rows)
 }
 if(!end||tables.some(t=>found[t]!==end.totals[t]))throw Error("This backup file is incomplete.")
 return end
}
