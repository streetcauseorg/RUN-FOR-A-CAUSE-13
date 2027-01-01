import {served} from "./app/addresses.mjs"
// The content rules are in proxy.ts, because they change with every page view.
const headers=[
 {key:"X-Content-Type-Options",value:"nosniff"},
 {key:"X-Frame-Options",value:"DENY"},
 {key:"Referrer-Policy",value:"same-origin"}, // pass links hold a private code
 {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"} // allow camera here when scanning returns
]
export default {
 poweredByHeader:false,
 async headers(){return [{source:"/:path*",headers}]},
 async rewrites(){return served.map(source=>({source,destination:"/"}))}
}
