import {NextRequest,NextResponse} from "next/server"
// Only scripts carrying this page view's own code may run, and no other site may frame the portal.
export function proxy(req:NextRequest){
 const nonce=btoa(crypto.randomUUID()),dev=process.env.NODE_ENV==="development"
 const rules=["default-src 'self'","script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'"+(dev?" 'unsafe-eval'":""),"style-src 'self' 'unsafe-inline'","img-src 'self' data: blob: https:","font-src 'self'","connect-src 'self'"+(dev?" ws:":""),"object-src 'none'","base-uri 'none'","form-action 'self'","frame-ancestors 'none'"].join("; ")
 const headers=new Headers(req.headers)
 headers.set("Content-Security-Policy",rules)
 const res=NextResponse.next({request:{headers}})
 res.headers.set("Content-Security-Policy",rules)
 return res
}
export const config={matcher:["/((?!api/|_next/|.*\\.[a-z0-9]+$).*)"]}
