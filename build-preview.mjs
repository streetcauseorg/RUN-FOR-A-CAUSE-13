import {mkdirSync,readFileSync,writeFileSync,copyFileSync,cpSync} from "node:fs"
import {execFileSync} from "node:child_process"
const root=".vercel-preview"
mkdirSync(root+"/app/demo",{recursive:true})
for(const name of ["layout.tsx","style.css","workbook.ts","sales.mjs","extras.tsx","sample.json","templates.json"]){
 copyFileSync("app/"+name,root+"/app/"+name)
}
// The sample is plain files, so its pages are not made fresh for each visit.
writeFileSync(root+"/app/layout.tsx",readFileSync(root+"/app/layout.tsx","utf8").replace(/.*connection.*\r?\n/g,""))
cpSync("public",root+"/public",{recursive:true})
let s=readFileSync("app/demo/page.tsx","utf8").replaceAll("\r","")
s=s.replace(/import \{AccountForm,request\}.*\n/,"")
const a=s.indexOf(" const [signed,sign]")
const b=s.indexOf(" const [role,switchRole]")
if(a<0||b<a)throw Error("Review demo entry point")
s=s.slice(0,a)+' const signed=false, ready=true; function logout(){go("Logout")}\n'+s.slice(b)
s=s.replace("<AccountForm change/>","null").replace(/<AccountForm.*?\/>/,'<p>Demo ended. No information was saved.</p>').replace(/<button onClick=\{\(\)=>location.assign\("\/"\)\}>Sign in<\/button>/g,"").replace(/<h1>Volunteer login<\/h1>/,"<h1>RFC 13</h1>").replace("Sign in to change your password.","Password changes are unavailable in this sample walkthrough.").replace(/<button className="primary" onClick=\{\(\)=>go\("New Sale"\)/g,'<button className="primary" onClick={()=>go("New Sale")}')
if(s.includes("AccountForm")||s.includes("fetch("))throw Error("Unexpected server dependency")
writeFileSync(root+"/app/demo/page.tsx",s)
writeFileSync(root+"/app/page.tsx",'export {default} from "./demo/page"')
writeFileSync(root+"/next.config.mjs",'export default {output:"export",trailingSlash:true,devIndicators:false}')
writeFileSync(root+"/package.json",JSON.stringify({name:"rfc13-sample",private:true,dependencies:JSON.parse(readFileSync("package.json","utf8")).dependencies}))
execFileSync(process.execPath,["../node_modules/next/dist/bin/next","build","--webpack"],{cwd:root,stdio:"inherit"})
writeFileSync(root+"/out/vercel.json",JSON.stringify({framework:null,headers:[{source:"/(.*)",headers:[{key:"X-Robots-Tag",value:"noindex, nofollow"}]}]}))

