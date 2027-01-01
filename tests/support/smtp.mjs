// Sends all mail to a fake server on this computer. Loaded with NODE_OPTIONS=--import.
import tls from "node:tls"
import net from "node:net"
import {syncBuiltinESMExports} from "node:module"
const real=tls.connect
tls.connect=function(options,...rest){
 if(options?.port!==465)return real.call(this,options,...rest)
 return net.connect({host:"127.0.0.1",port:Number(process.env.SMTP_STUB)},rest.find(x=>typeof x==="function"))
}
syncBuiltinESMExports()
