export default {
 async rewrites(){
  return ["about","contact","pricing","privacy","terms","refunds"].map(key=>({source:"/"+key,destination:"/"}))
 }
}
