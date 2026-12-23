import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
const api=(window as any).lens
const time=(x:any)=>x?new Date(typeof x==='number'&&x<1e11?x*1000:x).toLocaleString('en-US',{month:'short',hourCycle:'h23',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—'
const labels=['Input','Output','Reasoning','Cache reads','Cache writes']
const formatCount=(value:number)=>value.toLocaleString('en-US')
const accounts={go:'OpenCode Go',deepseek:'DeepSeek'}
function App(){
 const [d,set]=useState<any>(),[page,nav]=useState(0),[id,pick]=useState(''),[turn,filter]=useState(''),[search,find]=useState(''),[msg,notice]=useState(''),[busy,wait]=useState(false)
 async function refresh(){const result=await api.dashboard();if(result?.rows)set(result)}
 useEffect(()=>{refresh();const t=setInterval(refresh,2000);return()=>clearInterval(t)},[])
 async function act(k:string,v?:any){wait(true);try{notice(await api[k](v));await refresh()}finally{wait(false)}}
 if(!d)return <h2>Connecting to the local database…</h2>
 const sessions=d.sessions.filter(s=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
 const s=sessions.find(x=>x.id===id)||sessions[0],rows=d.rows.filter(x=>x.session===s?.id)
 const shown=rows.filter(x=>!turn||x.turn===turn)
 const calls=shown.filter(x=>x.kind==='assistant')
 const totalCalls=turn?rows.filter(x=>x.kind==='assistant').length:calls.length
 const events=d.events.filter(x=>s&&x.session===s.id.slice(-8)&&(!turn||x.at>=shown[0]?.at&&x.at<(rows.find(y=>y.kind==='user'&&y.at>shown[0]?.at)?.at||Infinity))).map(x=>({...x,kind:'route'}))
 function select(x){pick(x);filter('');find('');nav(0)}
 return <main><header><strong><svg width="40" height="32" viewBox="0 0 40 32"><path d="M2 16Q20 -8 38 16Q20 40 2 16Z" fill="none" stroke="#68e9c4" strokeWidth="3"/><circle cx="20" cy="16" r="7" fill="#68e9c4"/><circle cx="22" cy="14" r="3" fill="#121920"/></svg>ArgusLens</strong><small>OpenCode Monitor</small><i/> {['Sessions','Routing log','Accounts & settings'].map((v,i)=><button key={i} className={page===i?'on':''} onClick={()=>nav(i)}>{v}</button>)}</header>
 <section>{d.meters.map((m,i)=><article key={i}><small>{['OpenCode Go · Subscription','Codex · Subscription','DeepSeek API · Monitor only'][i]}</small><h2>{m.error??(m.rows?i===2?m.rows[0].title+' '+m.rows[0].value:m.left+'% left':'Checking…')}</h2>
 {i<2&&<progress max="100" value={m.left??0}/>}
 {m.rows?.map((v,j)=><p key={j}>{v.title} · {v.value}{i<2?'%':''}{v.state&&' · '+v.state}
   {i<2&&<span className="reset">Resets {time(v.reset)}</span>}</p>)}<small>Last checked {time(m.at)}</small></article>)}</section>
 <aside><b>{d.installed?'Routing configured':'Monitor only'}</b>{d.error||'Sessions refresh every 2 seconds · Quotas refresh every minute'}<i/>{msg&&<small role="status">{msg}</small>}<button disabled={busy} onClick={()=>act('sync')}>{busy?'Working…':'Sync now'}</button></aside>
 {page===0?<div className="grid"><article className="list"><input placeholder="Search sessions or paths" value={search} onChange={e=>{find(e.target.value);filter('')}}/>
 {sessions.map(x=><button key={x.id} className={x===s?'on':''} onClick={()=>{pick(x.id);filter('')}}>{x.parent_id?'↳ ':''}{x.title}<small>{x.time_busy>x.time_idle?'Running':x.idle_outcome||'Idle'} · {x.id.slice(-8)}</small></button>)}</article>
 <article>{s?<><h3>{s.title}</h3><small>{s.directory}</small>{s.parent_id&&<button onClick={()=>select(s.parent_id)}>View parent session</button>}
 <select value={turn} onChange={e=>filter(e.target.value)}><option value="">All turns · {totalCalls} model {totalCalls===1?'call':'calls'}</option>{rows.filter(x=>x.kind==='user').map(x=><option key={x.turn} value={x.turn}>{time(x.at)} {x.text}</option>)}</select>
 <aside>{labels.map((l,i)=><span key={l}>{l} <b>{formatCount(calls.reduce((a,x)=>a+x.tokens[i],0))}</b></span>)}</aside>
 {[...shown,...events].sort((a,b)=>b.at-a.at).map((x,i)=><div className="line" key={i}><small>{[time(x.at),x.kind,x.agent,x.status].filter(Boolean).join(' · ')}</small>
 <div>{x.kind==='route'?'Planned · '+x.reason+' · '+x.tier+' → ':x.kind==='assistant'?'Actual · ':''}{x.provider&&x.provider+'/'}{x.model} {x.variant|| (x.kind==='assistant'?'· Variant unknown':'')} {x.text}</div>
 {x.kind==='assistant'&&<small>{labels.map((l,j)=>l+' '+formatCount(x.tokens[j])).join(' · ')} · Recorded cost {x.cost??'—'}</small>}
 {x.child&&<button onClick={()=>select(x.child)}>View child session</button>}</div>)}</>:<h3>{search?'No matching sessions':'Waiting for OpenCode sessions'}</h3>}</article></div>:page===1?<article><h3>Last 200 routing events</h3>{!d.events.length&&'No events yet. After enabling routing, restart OpenCode and select go-auto.'}{[...d.events].reverse().map((x,i)=><div key={i} className="line"><small>{time(x.at)} {x.session} · Go {x.go??'—'} · Codex {x.codex??'—'}</small>{[x.kind,x.reason,x.tier,x.model||'—'].filter(Boolean).join(' · ')}</div>)}</article>:
 <section className="settings"><article><h3>Connected accounts</h3><p>Keys are encrypted on this device. Leave a field blank to keep its current key. Codex uses your CLI sign-in.</p><form onSubmit={e=>{e.preventDefault();act('save',Object.fromEntries(new FormData(e.currentTarget)));e.currentTarget.reset()}}>{Object.entries(accounts).map(([n,name])=><div key={n}><input name={n} type="password" autoComplete="off" placeholder={name+' API key'}/><label><input type="checkbox" name={'remove'+n}/> Remove the {name} key</label></div>)}<button className="on" disabled={busy}>Save and sync</button></form></article>
 <article><h3>Global routing</h3><p>Routing tries Go, then a Codex subscription, then stops unless you allow a free fallback. It never selects the direct DeepSeek API. Match your OpenCode accounts and disable extra charges before enabling routing.</p><form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}><label><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> Allow Big Pickle as a free fallback. Submitted data may be used for training.</label><button disabled={busy||d.installed} className="on">Back up and enable</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>Restore configuration</button></form></article></section>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>)