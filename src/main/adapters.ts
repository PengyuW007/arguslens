import type {Monitor} from '../shared/connections.ts'

function left(used:number){
  if(!Number.isFinite(used)||used<0||used>100)throw Error('Invalid usage')
  return 100-used
}
function subscription(rows:{value:number}[]){
  if(!rows.length)throw Error('Missing quota windows')
  return {rows,left:Math.min(...rows.map(row=>row.value))}
}

type Adapter<M extends Monitor>={
  parse:(data:any)=>{rows:unknown[],left:M['metric'] extends 'balance'?boolean:number}
} & (M['auth'] extends 'key'?{url:string}:{command:'codex'})

// Each local monitor must supply a transport and a parser for its declared metric.
export const adapters={
  go:{
    url:'https://opencode.ai/inference/go/v1/usage',
    parse(data){
      return subscription(['rolling','weekly','monthly'].map((period,i)=>{
        const v=data.usage[period]
        return {period:i===0?'hours':period,hours:i===0?5:undefined,
          value:v.status==='ok'?left(v.percent):0,reset:v.resetsAt,state:v.status}
      }))
    }
  },
  codex:{
    command:'codex',
    parse(data){
      const c=data.rateLimitsByLimitId?.codex||data.rateLimits
      if(c.limitId&&c.limitId!=='codex')throw Error('Unexpected quota account')
      return subscription([c.primary,c.secondary].filter(Boolean).map(v=>({
        period:v.windowDurationMins?'hours':'subscription',
        hours:v.windowDurationMins?v.windowDurationMins/60:undefined,
        value:c.rateLimitReachedType?0:left(v.usedPercent),reset:v.resetsAt,state:c.rateLimitReachedType
      })))
    }
  },
  deepseek:{
    url:'https://api.deepseek.com/user/balance',
    parse(data){
      const rows=data.balance_infos.map((v:any)=>({
        currency:v.currency,value:v.total_balance,paid:v.topped_up_balance,bonus:v.granted_balance
      }))
      if(!rows.length)throw Error('Missing balances')
      return {rows,left:rows.some((v:any)=>Number(v.value)>0)}
    }
  }
} satisfies {[M in Monitor as M['id']]:Adapter<M>}

export function meter(id:Monitor['id'],data:unknown){
  if(!Object.hasOwn(adapters,id))throw Error('Unknown monitor')
  return adapters[id].parse(data)
}
