import {provision} from "./accounts.mjs"
const [phone,role]=process.argv.slice(2)
let password=""
for await(const chunk of process.stdin)password+=chunk
await provision(phone,role,password.trimEnd())
console.log("Local account created")
