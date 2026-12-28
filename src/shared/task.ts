// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const tokenLabels=['input','output','reasoning','cacheRead','cacheWrite'] as const

type TaskRow={
  session:string
  kind:string
  at:number
  turn?:string
  tokens?:number[]
  provider?:string
  model?:string
  variant?:string
  cost?:number
  missingWrite?:boolean
  priceSource?:import('./usage.ts').Estimate['source']
  status?:string
  agent?:string
  text?:string
  child?:string
  reason?:string
  note?:string
  go?:number|null
  codex?:number|null
  tier?:string
}

export type TimelineEntry=TaskRow & {calls?:TaskRow[]}

function addTokens(totals:number[],row:Pick<TaskRow,'tokens'>){
  let total=0
  tokenLabels.forEach((_,i)=>{
    const value=Number(row.tokens?.[i])||0
    totals[i]+=value
    total+=value
  })
  return total
}

export function summarizeCalls(rows:Iterable<Pick<TaskRow,'kind'|'tokens'|'provider'|'model'|'variant'>>,groupModels=true){
  const totals=tokenLabels.map(()=>0)
  const groups=new Map<string,{provider:string,model:string,variant:string,count:number,totalTokens:number}>()
  let calls=0
  for(const row of rows){
    if(row.kind!=='assistant')continue
    calls++
    const totalTokens=addTokens(totals,row)
    if(!groupModels)continue
    const provider=row.provider||'',model=row.model||'',variant=row.variant||''
    const key=JSON.stringify([provider,model,variant])
    const group=groups.get(key)
    if(group){
      group.count++
      group.totalTokens+=totalTokens
    }else groups.set(key,{provider,model,variant,count:1,totalTokens})
  }
  const distribution=Array.from(groups.values()).sort((a,b)=>b.count-a.count)
  return {calls,totals,distribution}
}

function sameCallSettings(a:TaskRow,b:TaskRow){
  return a.kind==='assistant'&&b.kind==='assistant'&&a.session===b.session&&
    (a.provider||'')===(b.provider||'')&&(a.model||'')===(b.model||'')&&(a.variant||'')===(b.variant||'')
}

function timelineEntry(calls:TaskRow[]):TimelineEntry{
  const latest=calls[0]
  if(calls.length===1)return latest
  const tokens=tokenLabels.map(()=>0)
  let cost:number|undefined=0
  for(const call of calls){
    addTokens(tokens,call)
    if(call.cost==null||!Number.isFinite(call.cost)||call.cost<0)cost=undefined
    else if(cost!==undefined)cost+=call.cost
  }
  // Only show a complete price. Remove floating-point noise from summed decimal costs.
  const missingWrite=calls.some(call=>call.missingWrite||call.tokens?.[4]==null)
  const priceSource=calls.every(call=>call.priceSource==='subscription')?'subscription':
    cost===undefined?'unpriced':calls.some(call=>call.priceSource==='catalogPrice')?'catalogPrice':'recorded'
  return {...latest,calls,tokens,missingWrite,priceSource,cost:cost===undefined?undefined:Number(cost.toPrecision(15))}
}

export function timelineRows(rows:TaskRow[],overview:boolean,limit=200){
  const ordered=overview?rows.filter(row=>row.kind==='assistant'):[...rows]
  ordered.sort((a,b)=>a.at-b.at).reverse()
  const groups:TaskRow[][]=[]
  const bySession=new Map<string,TaskRow[]>()
  for(const row of ordered){
    // Other sessions may interleave. In details, preserve turn boundaries and every intervening event.
    const group=overview?bySession.get(row.session):groups.at(-1)
    if(group&&sameCallSettings(group[0],row)&&(overview||group[0].turn===row.turn)){
      group.push(row)
    }else{
      const next=[row]
      groups.push(next)
      if(overview)bySession.set(row.session,next)
    }
  }
  // Limit complete groups so a long run never loses its earliest calls.
  return (overview?groups.slice(0,limit):groups).map(timelineEntry)
}

export function taskUsage(rows:TaskRow[],session:string|undefined,turn:string){
  const sessionRows=session?rows.filter(row=>row.session===session):[]
  const shown=turn?sessionRows.filter(row=>row.turn===turn):sessionRows
  const {calls,totals,distribution}=summarizeCalls(shown)
  const sessionCalls=turn?sessionRows.filter(row=>row.kind==='assistant').length:calls
  return {sessionRows,shown,calls,sessionCalls,totals,distribution}
}

type Session={
  id:string
  parent_id?:string|null
  title:string
  time_busy:number|null
  time_idle:number|null
  idle_outcome?:string|null
}

export function idleStatus(outcome?:string|null){
  switch(outcome){
    case 'succeeded':case 'failed':case 'interrupted':return outcome
    default:return outcome?'unknown':'idle'
  }
}

export function sessionStatus(session:Session){
  if(session.time_busy!=null && session.time_busy>(session.time_idle??-1))return 'running'
  return idleStatus(session.idle_outcome)
}

export function savedBranches(raw:string|null){
  try{
    const ids=JSON.parse(raw||'[]')
    if(Array.isArray(ids))return new Set<string>(ids.filter(id=>typeof id==='string'&&id))
  }catch{/* Ignore an invalid local preference. */}
  return new Set<string>()
}

export function revealAncestors(sessions:Session[],target:string,collapsed:ReadonlySet<string>){
  const parents=new Map(sessions.map(s=>[s.id,s.parent_id]))
  const next=new Set(collapsed),seen=new Set([target])
  let parent=parents.get(target)
  while(parent && !seen.has(parent)){
    seen.add(parent)
    next.delete(parent)
    parent=parents.get(parent)
  }
  return next
}

// A parent can be older than its children or absent from the filtered snapshot.
export function sessionTree(sessions:Session[],collapsed:ReadonlySet<string>=new Set()){
  const children=new Map<string,Session[]>()
  const ids=new Set(sessions.map(s=>s.id))
  for(const session of sessions){
    const parent=session.parent_id
    if(!parent || !ids.has(parent))continue
    if(!children.has(parent))children.set(parent,[])
    children.get(parent)!.push(session)
  }
  const result:{session:Session,depth:number,hasChildren:boolean}[]=[]
  const visited=new Set<string>()
  function visit(session:Session,depth:number,hidden=false){
    if(visited.has(session.id))return
    visited.add(session.id)
    const branch=children.get(session.id)||[]
    if(!hidden)result.push({session,depth,hasChildren:branch.some(child=>!visited.has(child.id))})
    // Visit hidden descendants too so the cycle fallback cannot promote them to roots.
    for(const child of branch)visit(child,depth+1,hidden||collapsed.has(session.id))
  }
  for(const s of sessions)if(!s.parent_id || !ids.has(s.parent_id))visit(s,0)
  // Keep malformed cycles visible without recursing indefinitely.
  for(const s of sessions)if(!visited.has(s.id))visit(s,0)
  return result
}

export function sessionList(sessions:Session[],collapsed:ReadonlySet<string>){
  const rows=sessionTree(sessions,collapsed)
  const hasBranches=rows.some(row=>row.hasChildren)
  const anyOpen=rows.some(row=>row.hasChildren&&!collapsed.has(row.session.id))
  function toggleAll(){
    // Include nested parents even if their own parent is already collapsed.
    if(!anyOpen)return new Set<string>()
    return new Set(sessionTree(sessions).filter(row=>row.hasChildren).map(row=>row.session.id))
  }
  return {rows,hasBranches,anyOpen,toggleAll}
}
