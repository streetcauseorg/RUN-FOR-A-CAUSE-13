import {createContext,useContext,useEffect,useState} from "react"
import {usePathname,useSearchParams} from "next/navigation"
import {api} from "./ui"

// Goes up after every change, so the open screen loads its figures again.
export const Version=createContext(0)
export function useView(view:string,params:Record<string,any>={},active=true){
 const version=useContext(Version),[state,set]=useState<any>({}),[tries,again]=useState(0)
 const query="?"+new URLSearchParams({...Object.fromEntries(Object.entries(params).filter(([,v])=>v)),view})
 useEffect(()=>{
  if(!active)return
  let old=false
  api(null,query).then(data=>{if(!old)set({data,query})}).catch(e=>{if(!old)set(s=>({...s,error:e.message}))})
  return ()=>{old=true}
 },[query,version,tries,active])
 return {...state,loading:state.query!==query&&!state.error,retry:()=>again(n=>n+1)}
}
export const Waiting=({error,retry}:{error?:string,retry?:()=>void})=>error?<p role="alert">{error} <button onClick={retry}>Try again</button></p>:<p>Loading...</p>
// Search and page number live in the address, so Back and refresh keep them.
export function useList(view:string,more:Record<string,any>={}){
 const at=useSearchParams(),path=usePathname(),q=at.get("q")||"",p=Number(at.get("p"))||0
 const [text,type]=useState(q)
 const url=(q:string,p:number)=>{const s=new URLSearchParams({...(q?{q}:{}),...(p?{p:String(p)}:{})}).toString();return path+(s?"?"+s:"")}
 useEffect(()=>{type(t=>t.trim()===q?t:q)},[q])
 useEffect(()=>{
  if(text.trim()===q)return
  const timer=setTimeout(()=>history.replaceState(null,"",url(text.trim(),0)),300)
  return ()=>clearTimeout(timer)
 },[text])
 const turn=(n:number)=>{history.pushState(null,"",url(q,n));window.scrollTo(0,0)}
 const list=useView(view,{...more,q,p})
 return {...list,first:()=>{if(p)history.replaceState(null,"",url(q,0))},
  filter:(label="Search by name or number")=><input type="search" aria-label="Search" placeholder={label} value={text} onChange={e=>type(e.target.value)}/>,
  pager:<div className="row">{p>0&&<button onClick={()=>turn(p-1)}>Previous 50</button>}{(list.data?.more||list.data?.board?.more)&&<button onClick={()=>turn(p+1)}>Next 50</button>}</div>}
}
