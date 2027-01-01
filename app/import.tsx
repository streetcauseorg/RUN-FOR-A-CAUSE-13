import {useState} from "react"
export function SheetImport({reload}){
 const [file,set]=useState<File>(),[rows,show]=useState<any[]>([]),[status,tell]=useState(""),[busy,wait]=useState(false)
 async function send(commit=false){
  wait(true)
  const body=new FormData()
  body.append("sheet",file)
  body.append("commit",commit?"yes":"no")
  try{
   const r=await fetch("/api/import",{method:"POST",body})
   const data=await r.json()
   if(!r.ok)throw Error(data.error)
   show(data)
   const n=data.filter(row=>!row.error).length
   tell(n+(commit?" accounts created. Ask people to sign in with their email ID. Their first-time password is their mobile number.":" valid rows. Review before importing."))
   if(commit){set(null);await reload()}
  }catch(e){tell(e.message)}finally{wait(false)}
 }
 return <><p>Upload an XLSX or CSV file up to 4 MB with Name, Phone, Email, College, Level and Reports to. Use a senior’s phone or existing volunteer number. Leave the senior blank for L8.</p>
 <input type="file" accept=".csv,.xlsx" disabled={busy} onChange={e=>{set(e.target.files[0]);show([]);tell("")}}/>
 <button disabled={!file||busy} onClick={()=>send()}>Preview</button>
 {file&&rows.some(r=>!r.error)&&<button disabled={busy} className="primary" onClick={()=>send(true)}>Import valid rows</button>}
 <p role="status">{busy?"Reading file...":status}</p>
 <div className="table"><table><tbody>{rows.map(r=><tr key={r.index}><td>{r.index}</td><td>{r.name}</td><td>{r.level}</td><td>{r.error||r.id||"Ready"}</td></tr>)}</tbody></table></div></>
}
