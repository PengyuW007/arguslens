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
}

export function summarizeCalls(rows:Iterable<Pick<TaskRow,'kind'|'tokens'|'provider'|'model'|'variant'>>){
  const totals=tokenLabels.map(()=>0)
  const groups=new Map<string,{provider:string,model:string,variant:string,count:number}>()
  let calls=0
  for(const row of rows){
    if(row.kind!=='assistant')continue
    calls++
    tokenLabels.forEach((_,i)=>totals[i]+=Number(row.tokens?.[i])||0)
    const provider=row.provider||'',model=row.model||'',variant=row.variant||''
    const key=JSON.stringify([provider,model,variant])
    const group=groups.get(key)
    if(group)group.count++
    else groups.set(key,{provider,model,variant,count:1})
  }
  const distribution=Array.from(groups.values()).sort((a,b)=>b.count-a.count)
  return {calls,totals,distribution}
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
  time_busy:number
  time_idle:number
  idle_outcome?:string
}

// A parent can be older than its children or absent from the filtered snapshot.
export function sessionTree(sessions:Session[]){
  const children=new Map<string,Session[]>()
  const ids=new Set(sessions.map(s=>s.id))
  for(const session of sessions){
    const parent=session.parent_id
    if(!parent || !ids.has(parent))continue
    if(!children.has(parent))children.set(parent,[])
    children.get(parent)!.push(session)
  }
  const result:{session:Session,depth:number}[]=[]
  const visited=new Set<string>()
  function visit(session:Session,depth:number){
    if(visited.has(session.id))return
    visited.add(session.id)
    result.push({session,depth})
    for(const child of children.get(session.id)||[])visit(child,depth+1)
  }
  for(const s of sessions)if(!s.parent_id || !ids.has(s.parent_id))visit(s,0)
  // Keep malformed cycles visible without recursing indefinitely.
  for(const s of sessions)if(!visited.has(s.id))visit(s,0)
  return result
}
