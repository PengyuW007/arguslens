export function quotaView(value:string|null){
 return value==='cards'?'cards':'list'
}

export function expandedQuota(preferences:Record<string,boolean>,name:string,count:number){
 return typeof preferences[name]==='boolean'?preferences[name]:count<=3
}

export function quotaLevel(left:number){
 return left<=0?'quotaEmpty':left<=10?'quotaLow':null
}
