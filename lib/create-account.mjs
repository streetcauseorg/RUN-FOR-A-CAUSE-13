import {provision,replaceAdminPassword} from "./accounts.mjs"
const [phone,role]=process.argv.slice(2)
let password=""
for await(const chunk of process.stdin)password+=chunk
password=password.trimEnd()
if(role==="ADMIN"&&await replaceAdminPassword(phone,password))console.log("Administrator password replaced")
else{
 await provision(phone,role,password)
 console.log("Local account created")
}
