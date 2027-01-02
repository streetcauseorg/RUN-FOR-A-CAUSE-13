import {useEffect,useRef,useState} from "react"
import {time} from "./ui"
// Shown over the page. Closes with the cross, Esc, or a click outside the photo.
function IdPhoto({person,close}:any){
 const box=useRef<HTMLDialogElement>(null),[failed,fail]=useState(false)
 useEffect(()=>{box.current.showModal()},[])
 return <dialog className="id-photo" ref={box} onClose={close} onClick={e=>{if(e.target===box.current)box.current.close()}} aria-label={"ID proof of "+person.name}>
 <div className="id-head"><b>{person.name} · {person.level}</b><button type="button" aria-label="Close" onClick={()=>box.current.close()}>✕</button></div>
 {failed?<p>This ID proof is not available. Refresh the page and try again.</p>:<img src={"/api/proof?number="+person.number} alt={"ID proof of "+person.name} onError={()=>fail(true)}/>}</dialog>
}
// Registration requests. On a phone each row becomes a block with its own labels.
export function RequestTable({rows,run,busy,senior}:any){
 const [shown,show]=useState<any>(null)
 const heads=["Name","Level","Phone","Email","College","Address","ID proof","Registered",...(senior?["Senior"]:[]),"Decision"]
 return <>{shown&&<IdPhoto key={shown.number} person={shown} close={()=>show(null)}/>}<div className="table"><table className="requests"><thead><tr>{heads.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
 <tbody>{rows.map(p=>{
  const cells=[<b>{p.name}</b>,p.level,p.phone,p.email,p.college,p.address||"Not given",p.proof?<button type="button" className="view" onClick={()=>show(p)}>View ID proof</button>:"No ID proof",time(Number(p.created)),...(senior?[senior(p)]:[]),
   <div className="decide">{["Approve","Reject"].map(decision=><button key={decision} className={decision==="Approve"?"primary":""} aria-label={decision+" "+p.name} disabled={busy||decision==="Approve"&&!!p.parent&&p.parentActive===0} onClick={()=>run({action:"decide",decision,number:p.number})}>{decision}</button>)}</div>]
  return <tr key={p.number}>{cells.map((c,i)=><td key={heads[i]} data-label={heads[i]}>{c}</td>)}</tr>
 })}</tbody></table></div></>
}
