"use client"
import {useEffect,useRef,useState} from "react"
export function Camera({onCode}){
 const video=useRef<HTMLVideoElement>(null)
 const [active,set]=useState(false),[message,tell]=useState("")
 useEffect(()=>{
  if(!active)return
  let stopped=false,stream:MediaStream,timer
  const close=()=>{stopped=true;clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())}
  async function start(){
   const jsQR=(await import("jsqr")).default
   if(stopped)return
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}})
   if(stopped)return close()
   const v=video.current
   v.srcObject=stream
   await v.play()
   if(stopped)return
   const canvas=document.createElement("canvas")
   const ctx=canvas.getContext("2d",{willReadFrequently:true})
   timer=setInterval(()=>{
    if(!v.videoWidth)return
    canvas.width=Math.min(800,v.videoWidth)
    canvas.height=canvas.width*v.videoHeight/v.videoWidth
    ctx.drawImage(v,0,0,canvas.width,canvas.height)
    const img=ctx.getImageData(0,0,canvas.width,canvas.height)
    const result=jsQR(img.data,img.width,img.height)
    if(result){close();set(false);onCode(result.data)}
   },250)
  }
  start().catch(()=>{close();set(false);tell("Camera unavailable. Enter the pass code below.")})
  return close
 },[active])
 return <><button onClick={()=>{tell("");set(!active)}}>{active?"Stop camera":"Scan with camera"}</button>{active&&<video style={{width:"100%",maxWidth:480}} muted playsInline ref={video}/>}<p>{message}</p></>
}
