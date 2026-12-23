import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
const api=(window as any).lens
const time=(x:any)=>x?new Date(typeof x==='number'&&x<1e11?x*1000:x).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—'
const labels=['输入','输出','推理','缓存读取','缓存写入']
const meterNames=['OpenCode Go · 订阅','Codex · 订阅','DeepSeek API · 余额']
function App(){
 const [d,set]=useState<any>(),[page,nav]=useState(0),[id,pick]=useState(''),[turn,filter]=useState(''),[search,find]=useState(''),[msg,notice]=useState(''),[busy,wait]=useState(false)
 async function refresh(){const result=await api.dashboard();if(result?.rows)set(result)}
 useEffect(()=>{refresh();const t=setInterval(refresh,2000);return()=>clearInterval(t)},[])
 async function act(k:string,v?:any){wait(true);notice('');try{notice(await api[k](v));await refresh()}finally{wait(false)}}
 if(!d)return <main className="loading"><h2>正在连接本地数据库…</h2></main>
 const sessions=(d.sessions||[]).filter((s:any)=>(s.title+' '+s.directory).toLowerCase().includes(search.toLowerCase()))
 const s=sessions.find((x:any)=>x.id===id)||sessions[0],rows=(d.rows||[]).filter((x:any)=>x.session===s?.id)
 const shown=rows.filter((x:any)=>!turn||x.turn===turn)
 const calls=shown.filter((x:any)=>x.kind==='assistant')
 const first=shown[0]?.at
 const nextUser=rows.find((x:any)=>x.kind==='user'&&x.at>first)?.at||Infinity
 const events=(d.events||[]).filter((x:any)=>s&&x.session===s.id.slice(-8)&&(!turn||x.at>=first&&x.at<nextUser)).map((x:any)=>({...x,kind:'route'}))
 function select(x:string){pick(x);filter('');find('');nav(0)}
 return <main>
  <header>
   <strong><svg width="34" height="28" viewBox="0 0 40 32" aria-hidden="true"><path d="M2 16Q20 -8 38 16Q20 40 2 16Z" fill="none" stroke="#68e9c4" strokeWidth="3"/><circle cx="20" cy="16" r="7" fill="#68e9c4"/><circle cx="22" cy="14" r="3" fill="#121920"/></svg>ArgusLens</strong>
   <small className="brand-sub">独眼巨人之眼</small><i/>
   <nav>{['任务调度','订阅与额度','自动调度记录'].map((v,i)=><button key={i} className={page===i?'on':''} onClick={()=>nav(i)}>{v}</button>)}</nav>
  </header>
  <div className="statusbar"><span className={d.installed?'dot active':'dot'}/><b>{d.installed?'自动调度已启用':'仅监控'}</b><span>{d.error||'OpenCode 本地会话 · 每 2 秒刷新'}</span><i/>{msg&&<span className="notice">{msg}</span>}<button disabled={busy} onClick={()=>act('sync')}>{busy?'同步中…':'立即同步额度'}</button></div>
  {page===0?<section className="task-layout">
   <article className="session-panel">
    <div className="panel-heading"><div><h3>任务列表</h3><small>最近 {sessions.length} 个会话</small></div><span className="count">{sessions.length}</span></div>
    <input className="search" placeholder="搜索会话或目录" value={search} onChange={e=>{find(e.target.value);filter('')}}/>
    <div className="session-list">{sessions.map((x:any)=><button key={x.id} className={'session-item '+(x===s?'selected':'')} onClick={()=>{pick(x.id);filter('')}}>
     <span className={'state-dot '+(x.time_busy>x.time_idle?'running':'')}/><span className="session-copy"><b>{x.parent_id?'↳ ':''}{x.title||'未命名任务'}</b><small>{x.time_busy>x.time_idle?'运行中':x.idle_outcome||'空闲'} · {x.id.slice(-8)}</small></span>
    </button>)}</div>
   </article>
   <article className="task-detail">
    {s?<><div className="panel-heading detail-heading"><div><small>任务详情</small><h3>{s.title||'未命名任务'}</h3><small className="directory">{s.directory}</small></div>{s.parent_id&&<button onClick={()=>select(s.parent_id)}>返回父会话</button>}</div>
     <div className="task-controls"><label>轮次<select value={turn} onChange={e=>filter(e.target.value)}><option value="">全部轮次 · {calls.length} 次调用</option>{rows.filter((x:any)=>x.kind==='user').map((x:any)=><option key={x.turn} value={x.turn}>{time(x.at)} {x.text}</option>)}</select></label><div className="task-meta"><span>状态 <b>{s.time_busy>s.time_idle?'运行中':s.idle_outcome||'空闲'}</b></span><span>会话 <b>{s.id.slice(-8)}</b></span></div></div>
     <div className="token-summary">{labels.map((l,i)=><div key={l}><small>{l}</small><b>{calls.reduce((a:number,x:any)=>a+(Number(x.tokens?.[i])||0),0).toLocaleString()}</b></div>)}</div>
     <div className="timeline"><div className="table-head"><span>时间 / 类型</span><span>模型与任务事件</span><span>用量</span></div>
      {[...shown,...events].sort((a:any,b:any)=>b.at-a.at).map((x:any,i:number)=><div className="timeline-row" key={i}>
       <div className="timeline-time"><small>{time(x.at)}</small><span className={'kind kind-'+x.kind}>{x.kind==='route'?'路由':x.kind==='assistant'?'调用':x.kind==='user'?'用户':x.kind==='delegate'?'子任务':x.kind}</span></div>
       <div className="timeline-main"><div>{x.kind==='route'?'计划 · '+x.reason+' · '+x.tier+' → ':x.kind==='assistant'?'实际 · ':''}{x.provider&&x.provider+'/'}{x.model||''} {x.variant|| (x.kind==='assistant'?'· 等级未记录':'')}</div>
        {(x.text||x.kind==='route')&&<small>{x.kind==='route'?'':x.text}</small>}{x.kind==='assistant'&&<small className="muted">{labels.map((l,j)=>l+' '+(x.tokens?.[j]||0)).join('　')}　记录成本 {x.cost??'—'}</small>}
        {x.child&&<button className="small-button" onClick={()=>select(x.child)}>查看子任务</button>}
       </div><div className="timeline-usage">{x.kind==='assistant'?<><b>{(x.tokens||[]).reduce((a:number,n:number)=>a+(Number(n)||0),0).toLocaleString()}</b><small>{x.status||'—'}</small></>:<small>{x.status||x.agent||'—'}</small>}</div>
      </div>)}
      {!shown.length&&!events.length&&<div className="empty">当前轮次暂无任务记录</div>}
     </div>
    </>:<div className="empty">等待 OpenCode 会话</div>}
   </article>
  </section>:page===1?<div className="quota-page">
   <div className="page-title"><div><h2>订阅与额度</h2><small>账户用量与全局调度配置</small></div></div>
   <section className="meter-grid">{(d.meters||[]).map((m:any,i:number)=><article className="meter-card" key={i}>
    <div className="panel-heading"><div><small>{meterNames[i]||'账户状态'}</small><h3>{m.error??(m.rows?i===2?m.rows[0].title+' '+m.rows[0].value:m.left+'% 剩余':'查询中…')}</h3></div><span className="meter-index">0{i+1}</span></div>
    {i<2&&<div className="progress-track"><span style={{width:Math.max(0,Math.min(100,m.left??0))+'%'}}/></div>}
    <div className="meter-rows">{(m.rows||[]).map((v:any,j:number)=><div className="meter-row" key={j}><span><b>{v.title}</b><small>{v.state||'状态正常'}</small></span><strong>{i<2?v.value+'%':v.value}</strong><small>{v.reset?'重置 '+time(v.reset):''}</small></div>)}</div>
    <div className="meter-foot">最近查询 <span>{time(m.at)}</span></div>
   </article>)}</section>
   <section className="settings">
    <article><div className="panel-heading"><div><h3>账户连接</h3><small>密钥由系统加密保存，留空保留现有密钥</small></div></div>
     <form onSubmit={e=>{e.preventDefault();act('save',Object.fromEntries(new FormData(e.currentTarget)));e.currentTarget.reset()}}>
      {['go','deepseek'].map(n=><div className="key-row" key={n}><input name={n} type="password" autoComplete="off" placeholder={n+' API Key'}/><label><input type="checkbox" name={'remove'+n}/> 删除密钥</label></div>)}
      <div className="form-actions"><span>Codex 使用 CLI 登录状态</span><button className="primary" disabled={busy}>保存并同步</button></div>
     </form>
    </article>
    <article><div className="panel-heading"><div><h3>全局自动调度</h3><small>Go → Codex 订阅 → 停止</small></div><span className={'tag '+(d.installed?'good':'')}>{d.installed?'已启用':'未启用'}</span></div>
     <p className="help-text">DeepSeek 直连不参与付费回退。启用前确认账户一致并关闭额外扣费。</p>
     <form onSubmit={e=>{e.preventDefault();act('enable',new FormData(e.currentTarget).has('free'))}}>
      <label className="free-option"><input name="free" type="checkbox" defaultChecked={d.free} disabled={d.installed}/> 允许免费 Big Pickle 兜底 <small>可能用于训练</small></label>
      <div className="form-actions"><button disabled={busy||d.installed} className="primary">备份并启用</button><button type="button" disabled={busy||!d.installed} onClick={()=>act('restore')}>还原配置</button></div>
     </form>
    </article>
   </section>
  </div>:<div className="records-page">
   <div className="page-title"><div><h2>自动调度记录</h2><small>最近 {Math.min((d.events||[]).length,200)} 条路由决策 · 仅供参考，实际模型以任务记录为准</small></div><span className="tag">{d.installed?'调度运行中':'监控模式'}</span></div>
   <article className="records-card"><div className="table-head records-head"><span>时间</span><span>会话</span><span>额度快照</span><span>决策与模型</span></div>
    {!d.events?.length?<div className="empty">暂无自动调度记录。启用后重启 OpenCode，并选择 go-auto。</div>:[...d.events].reverse().map((x:any,i:number)=><div key={i} className="record-row">
     <span className="record-time">{time(x.at)}</span><span className="record-session">{x.session||'—'}</span><span className="record-quota"><b>Go {x.go??'—'}%</b><small>Codex {x.codex??'—'}%</small></span><span className="record-decision"><b>{x.kind||'决策'} · {x.reason||'—'}</b><small>{x.tier||'—'}　→　{x.model||'未指定模型'}</small></span>
    </div>)}
   </article>
  </div>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
