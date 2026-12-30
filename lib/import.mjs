import {all,one,run,check,activate,transaction,contact,log} from "./portal.mjs"
import {random} from "./accounts.mjs"
import {forgot} from "./recovery.mjs"
import ExcelJS from "exceljs"
import {Readable} from "node:stream"

export async function importRows(d,m,file,commit){
 check(m?.level==="Admin"&&file?.size>0&&file.size<5000000,"Choose an Excel or CSV file under 5 MB.")
 const book=new ExcelJS.Workbook(),buffer=Buffer.from(await file.arrayBuffer())
 if(file.name.toLowerCase().endsWith(".csv"))await book.csv.read(Readable.from([buffer]))
 else await book.xlsx.load(buffer)
 const sheet=book.worksheets[0]
 check(sheet&&sheet.rowCount<=2501,"Import up to 2,500 volunteers at a time.")
 const header=sheet.getRow(1)
 const fields=["name","phone","email","college","level","reports to"]
 const columns={}
 header.eachCell((cell,i)=>{columns[cell.text.toLowerCase().trim()]=i})
 check(fields.every(k=>columns[k]),"Required headers: Name, Phone, Email, College, Level, Reports to.")
 const existing=await all(d,"SELECT m.id,m.level,m.active,m.email,u.phone FROM rfc13.members m JOIN rfc13.users u ON m.id=u.volunteer")
 const waiting=await all(d,"SELECT email,phone FROM rfc13.applications WHERE status='Pending'")
 const phones=new Set([...existing,...waiting].map(p=>p.phone)),emails=new Set([...existing,...waiting].map(p=>p.email))
 const levels=["L8","L6","L4","L2","L1"]
 const parents=new Map()
 for(const p of existing.filter(p=>p.active)){parents.set(p.id,p);parents.set(p.phone,p)}
 const rows=[]
 sheet.eachRow((row,index)=>{
  if(index===1)return
  const [name,phone,email,college,level,parent]=fields.map(k=>row.getCell(columns[k]).text.trim())
  rows.push({index,name,phone,email:email.toLowerCase(),college,level:level.toUpperCase(),parent})
 })
 rows.sort((a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level))
 const unique=new Set(existing.map(p=>p.level))
 for(const row of rows){
  try{
   contact(row)
   check(row.college,"Missing college")
   check(!phones.has(row.phone)&&!emails.has(row.email),"Duplicate phone or email")
   check(levels.includes(row.level),"Unknown level")
   check(!["L8","L6"].includes(row.level)||!unique.has(row.level),"Duplicate senior level")
   const senior=parents.get(row.parent)
   check(row.level==="L8"?!row.parent:senior?.level===levels[levels.indexOf(row.level)-1],"Missing or invalid senior")
   phones.add(row.phone);emails.add(row.email);unique.add(row.level)
   parents.set(row.phone,row)
  }catch(e){row.error=e.message}
 }
 if(commit)await transaction(d,async()=>{
  for(const row of rows.filter(r=>!r.error)){
   const parent=parents.get(row.parent)?.id||""
   row.id=await activate(d,{...row,parent,salt:random(),digest:Buffer.from(random()+random(),"hex")})
   await forgot(d,row.phone)
   await log(d,m.id,"Imported",row.id)
  }
 })
 return rows.map(({index,name,level,error,id})=>({index,name,level,error,id}))
}
