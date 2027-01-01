// Every screen's own address. next.config.mjs serves the portal at each of them.
export const addresses={
 "Dashboard":"/","New Sale":"/new-sale","My Sales":"/sales","My Team":"/team","Pending Approvals":"/approvals","Leaderboard":"/leaderboard","My ID Card":"/id-card","Resources":"/resources",
 "Volunteers":"/volunteers","Add volunteer":"/add-volunteer","Import":"/import","Transactions":"/transactions","Needs review":"/needs-review","Settings":"/settings","Email queue":"/emails","Audit log":"/audit-log",
 "Reports":"/reports","Check-in":"/check-in","Change Password":"/change-password"
}
export const info={about:"About us",contact:"Contact",pricing:"Pricing",terms:"Terms",privacy:"Privacy",refunds:"Refunds"}
// A sale is at /sales/NUMBER and a team member at /team/NUMBER.
export function find(path){
 const [,first="",id=""]=path.split("/").map(decodeURIComponent)
 if(Object.hasOwn(info,first))return {page:info[first],info:first,id:""}
 const page=Object.keys(addresses).find(k=>addresses[k]==="/"+first)||""
 return {page:page==="My Sales"&&id?"Sale details":page,id}
}
export const served=[...Object.values(addresses).filter(a=>a!=="/"),"/sales/:id","/team/:id","/register","/forgot-password","/setup",...Object.keys(info).map(k=>"/"+k)]
