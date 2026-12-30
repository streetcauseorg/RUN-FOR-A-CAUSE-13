export function totals(rows){
 const paid=rows.filter(r=>r.status==="Paid")
 const sum=type=>paid.reduce((n,r)=>n+(r.type===type?r.units:0),0)
 const passes=sum("Pass"), donations=sum("Donation")
 return {passes, donations, units:passes+donations, amount:100*(passes+donations)}
}
export function descendants(people,id){
 const ids=new Set([id])
 for(const parent of ids){
  for(const p of people) if(p.parent===parent && p.id) ids.add(p.id)
 }
 ids.delete(id)
 return ids
}

export function saleUnits(type,value){
 const n=type==="Pass"?value:value/100
 if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(n*100)) throw Error("Invalid quantity")
 return n
}

export function statusAt(row,now){
 return row.status==="Pending" && row.expires<=now?"Expired":row.status
}

export function settle(rows,id,now){
 return rows.map(r=>r.id===id && statusAt(r,now)==="Pending"?{...r,status:"Paid"}:r)
}
export function rankings(people,rows,root,level,limit=Infinity){
 const scope=descendants(people,root)
 const board=people.filter(p=>scope.has(p.id)&&p.status==="Active"&&p.level===level).map(p=>{
  const ids=level==="L1"?new Set():descendants(people,p.id)
  ids.add(p.id)
  return {...p,units:totals(rows.filter(r=>ids.has(r.owner))).units}
 }).sort((a,b)=>b.units-a.units||a.name.localeCompare(b.name))
 let rank=0
 return board.slice(0,limit).map((p,i)=>{
  if(!i||board[i-1].units!==p.units)rank=i+1
  return {...p,rank}
 })
}
