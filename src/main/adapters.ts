import type {Monitor} from '../shared/connections.ts'

function left(used:number){
  if(!Number.isFinite(used)||used<0||used>100)throw Error('Invalid usage')
  return 100-used
}
function subscription(rows:{value:number}[]){
  if(!rows.length)throw Error('Missing quota windows')
  return {rows,left:Math.min(...rows.map(row=>row.value))}
}

function amount(value:unknown,allowDebt=false){
  if(typeof value!=='number'||!Number.isFinite(value)||(!allowDebt&&value<0))throw Error('Invalid amount')
  return value
}

function gatewayAmount(value:unknown,allowDebt=false){
  if(typeof value!=='string'||!/^-?\d+(?:\.\d+)?$/.test(value))throw Error('Invalid credit amount')
  return amount(Number(value),allowDebt)
}

function kimi(response:any,currency:'CNY'|'USD'){
  if(response.code!==0||response.status!==true||response.error)throw Error('Balance unavailable')
  const {available_balance,cash_balance,voucher_balance}=response.data
  // Debt can leave vouchers available. The provider supplies the spendable amount.
  const value=amount(available_balance,true)
  return {rows:[{currency,value,cash:amount(cash_balance,true),voucher:amount(voucher_balance)}],left:value>0}
}

type Remaining={
  subscription:number
  balance:boolean
  teamBalance:boolean
  keyLimit:boolean|null
}
type Adapter<M extends Monitor>={
  parse:(data:any)=>{rows:unknown[],left:Remaining[M['metric']]}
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
  },
  openrouter:{
    url:'https://openrouter.ai/api/v1/key',
    parse(response){
      if(response.error)throw Error('Key information unavailable')
      const {limit,limit_remaining,limit_reset,usage}=response.data
      const spent=amount(usage)
      if(limit===null&&limit_remaining===null){
        return {rows:[{currency:'USD',value:null,spent}],left:null}
      }
      // All-time spend may span multiple cap windows. Never subtract it from the cap.
      const value=amount(limit_remaining)
      const cap=amount(limit)
      if(value>cap||![null,'daily','weekly','monthly'].includes(limit_reset))throw Error('Invalid key limit')
      return {rows:[{currency:'USD',value,cap,window:limit_reset??'allTime',spent}],left:value>0}
    }
  },
  'moonshotai-cn':{
    url:'https://api.moonshot.cn/v1/users/me/balance',
    parse:data=>kimi(data,'CNY')
  },
  moonshotai:{
    url:'https://api.moonshot.ai/v1/users/me/balance',
    parse:data=>kimi(data,'USD')
  },
  vercel:{
    url:'https://ai-gateway.vercel.sh/v1/credits',
    parse(data){
      if(data.error)throw Error('Team credits unavailable')
      const value=gatewayAmount(data.balance,true)
      return {rows:[{currency:'USD',value,spent:gatewayAmount(data.total_used)}],left:value>0}
    }
  }
} satisfies {[M in Monitor as M['id']]:Adapter<M>}

export function meter(id:Monitor['id'],data:unknown){
  if(!Object.hasOwn(adapters,id))throw Error('Unknown monitor')
  return adapters[id].parse(data)
}
