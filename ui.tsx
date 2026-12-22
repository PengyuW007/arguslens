import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
const api=(window as any).lens
const time=(x:any)=>x?new Date(typeof x==='number'&&x<1e11?x*1000:x).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—'
const labels=['输入','输出','推理','缓存读取','缓存写入']
function App(){
 const [d,set]=useState<any>(),[page,nav]=useState(0),[id,pick]=useState(''),[turn,filter]=useState(''),[search,find]=useState(''),[msg,notice]=useState(''),[busy,wait]=useState(false)
 async function refresh(){const result=await api.dashboard();if(result?.rows)set(result)}
 useEffect(()=>{refresh();const t=setInterval(refresh,2000);return()=>clearInterval(t)},[])
 async function act(k:string,v?:any){wait(true);try{notice(await api[k](v));await refresh()}finally{wait(false)}}
 if(!d)return <h2>正在连接本地数据库…</h2>
 const sessions=d.sessions.filter(s=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
 const s=sessions.find(x=>x.id===id)||sessions[0],rows=d.rows.filter(x=>x.session===s?.id)
 const shown=rows.filter(x=>!turn||x.turn===turn)
 const calls=shown.filter(x=>x.kind==='assistant')
 const events=d.events.filter(x=>s&&x.session===s.id.slice(-8)&&(!turn||x.at>=shown[0]?.at&&x.at<(rows.find(y=>y.kind==='user'&&y.at>shown[0]?.at)?.at||Infinity))).map(x=>({...x,kind:'route'}))
 function select(x){pick(x);filter('');find('');nav(0)}
 return <main><header><strong><svg width="40" height="32" viewBox="0 0 40 32"><path d="M2 16Q20 -8 38 16Q20 40 2 16Z" fill="none" stroke="#68e9c4" strokeWidth="3"/><circle cx="20" cy="16" r="7" fill="#68e9c4"/><circle cx="22" cy="14" r="3" fill="#121920"/></svg>ArgusLens</strong><small>独眼巨人之眼</small><i/> {['任务监控','调度日志','账户与设置'].map((v,i)=><button key={i} className={page===i?'on':''} onClick={()=>nav(i)}>{v}</button>)}</header>
 <section>{d.meters.map((m,i)=><article key={i}><small>{['OpenCode Go · 订阅','Codex · 订阅','DeepSeek API · 仅监控'][i]}</small><h2>{m.error??(m.rows?i===2?m.rows[0].title+' '+m.rows[0].value:m.left+'% 剩余':'查询中…')}</h2>
 {i<2&&<progress max="100" value={m.left??0}/>}
 {m.rows?.map((v,j)=><p key={j}>{v.title}　{v.value}{i<2?'%　重置 '+time(v.reset):''}　{v.state}</p>)}<small>最近查询　{time(m.at)}</small></article>)}</section>
 <aside><b>{d.installed?'已写入调度配置':'仅监控'}</b>　{d.error||'本地每 2 秒更新 · 额度每分钟同步'}<i/>{msg}<button disabled={busy} onClick={()=>act('sync')}>{busy?'处理中…':'立即同步'}</button></aside>
 {page===0?<div className="grid"><article className="list"><input placeholder="搜索会话或目录" value={search} onChange={e=>{find(e.target.value);filter('')}}/>
 {sessions.map(x=><button key={x.id} className={x===s?'on':''} onClick={()=>{pick(x.id);filter('')}}>{x.parent_id?'↳ ':''}{x.title}<small>{x.time_busy>x.time_idle?'运行中':x.idle_outcome||'空闲'} · {x.id.slice(-8)}</small></button>)}</article>
 <article>{s?<><h3>{s.title}</h3><small>{s.directory}</small>{s.parent_id&&<button onClick={()=>select(s.parent_id)}>返回父会话</button>}
 <select value={turn} onChange={e=>filter(e.target.value)}><option value="">全部轮次 · {calls.length} 次调用</option>{rows.filter(x=>x.kind==='user').map(x=><option key={x.turn} value={x.turn}>{time(x.at)} {x.text}</option>)}</select>
 <aside>{labels.map((l,i)=><span key={l}>{l} <b>{calls.reduce((a,x)=>a+x.tokens[i],0).toLocaleString()}</b></span>)}</aside>
 {[...shown,...events].sort((a,b)=>b.at-a.at).map((x,i)=><div className="line" key={i}><small>{time(x.at)}　{x.kind}　{x.agent}　{x.status}</small>
 <div>{x.kind==='route'?'计划 · '+x.reason+' · '+x.tier+' → ':x.kind==='assistant'?'实际 · ':''}{x.provider&&x.provider+'/'}{x.model} {x.variant|| (x.kind==='assistant'?'· 等级未记录':'')}{x.text}</div>
 {x.kind==='assistant'&&<small>{labels.map((l,j)=>l+' '+x.tokens[j]).join('　')}　记录成本 {x.cost??'—'}</small>}
 {x.child&&<button onClick={()=>select(x.child)}>查看子任务</button>}</div>)}</>:<h3>等待 OpenCode 会话</h3>}</article></div>:page===1?<article><h3>最近 200 条路由事件</h3>{!d.events.length&&'暂无记录。启用后重启 OpenCode，选择 go-auto。'}{[...d.events].reverse().map((x,i)=><div key={i} className="line"><small>{time(x.at)}　{x.session}　Go {x.go??'—'} · Codex {x.codex??'—'}</small>{x.kind}　{x.reason}　{x.tier}　{x.model||'—'}</div>)}</article>:
 <section className="settings"><article><h3>账户连接</h3><p>密钥由系统加密保存。留空保留现有密钥。Codex 读取 CLI 登录。</p><form onSubmit={e=>{e.preventDefault();act('save',Object.fromEntries(new FormData(e.currentTarget)));e.currentTarget.reset()}}>{['go','deepseek'].map(n=><div key={n}><input name={n} type="password" autoComplete="off" placeholder={n+' API Key'}/><label><input type="checkbox" name={'remove'+n}/> 删除 {n} 密钥</label></div>)}<button className="on" disabled={busy}>保存并同步</button></form></article>
 <article><h3>全局自动调度</h3><p>Go → Codex 订阅 → 停止。DeepSeek 直连不参与付费回退。启用前请确认账户一致并关闭额外扣费。</p><form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}><label><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> 允许免费 Big Pickle 兜底（可能用于训练）</label><button disabled={busy||d.installed} className="on">备份并启用</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>还原配置</button></form></article></section>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>)