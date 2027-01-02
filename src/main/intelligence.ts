// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {originalLink,publicAuthors,publishers} from '../shared/news.ts'
import {XMLParser} from 'fast-xml-parser'
import {monitors,type Monitor} from '../shared/connections.ts'
import type {Bulletin,Feed,IncidentStage} from '../shared/ipc.ts'

type Source={url:string,author?:string,official?:boolean,mirror?:boolean,incidents?:boolean}
const status=(host:string,format='rss'):Source=>({url:'https://'+host+'/history.'+format})
const primary='https://teapawt.net/'
const alternate='https://ruf.st/'
// The alternate still emits its old HTTP hostname in metadata. Never follow those links.
const primaryPost=/^https:\/\/teapawt\.net\/(\w+)\/status\/(\d{15,20})(?:#m)?$/i
const alternatePost=/^https?:\/\/(?:nitter\.mizuki\.st|ruf\.st)\/(\w+)\/status\/(\d{15,20})(?:#m)?$/i
const primaryQuote=/https:\/\/(?:teapawt\.net|(?:www\.)?x\.com|twitter\.com)\/(\w+)\/status\/(\d{15,20})\b/i
const alternateQuote=/(?:https?:\/\/(?:nitter\.mizuki\.st|ruf\.st)|https:\/\/(?:(?:www\.)?x\.com|twitter\.com))\/(\w+)\/status\/(\d{15,20})\b/i
const social=(author:string,replies=false):Source[]=>[false,...(replies?[true]:[])].map(reply=>({
 author,url:primary+author+(reply?'/with_replies':'')+'/rss'
}))
const publisher=(author:keyof typeof publishers):Source=>({author,url:publishers[author],official:true})
const openai=[publisher('OpenAI'),status('status.openai.com'),...social('OpenAIDevs'),...social('sama')]
const opencode=[...social('opencode'),...social('thdxr',true)]
const kimi=[...social('Kimi_Moonshot'),...social('KimiDevs')]
const cn=[status('status.minimaxi.com'),...social('MiniMax__AI')]
const globalMini=[status('status.minimax.io'),...social('MiniMax__AI')]
export const sources:Record<Monitor['id'],Source[]>={
 codex:[...social('thsottiaux',true),...openai],
 'openai-api':openai,go:opencode,zen:opencode,
 anthropic:[status('status.claude.com','atom'),...social('AnthropicAI'),...social('bcherny',true)],
 gemini:[publisher('Gemini'),...social('GoogleAI'),...social('OfficialLoganK',true)],
 'kimi-code':kimi,'claude-code':[status('status.claude.com','atom'),...social('AnthropicAI')],
 copilot:[status('www.githubstatus.com'),...social('github')],
 'mimo-plan':[],'mimo':[],'tokenhub':[],'tokenhub-hunyuan':[],'poe':[],
 'huggingface':[],'huggingface-org':[],'synthetic':[],'novita':[],'fal':[],'antigravity-credits':[],
 'ollama-cloud':[],'venice':[],'aihubmix':[],'qoder':[],'qoder-cn':[],'stepfun':[],'workbuddy':[],doubao:[],
 'meta-muse':[],'muse-app':[],'trae-cn':[],bailian:[],grok:[],xai:[],antigravity:[],'ark-coding-plan':[],kiro:[],windsurf:[],
 cursor:[status('status.cursor.com'),publisher('Cursor')],
 harness:[status('status.deepseek.com'),...social('DeepSeek_AI')],
 deepseek:[status('status.deepseek.com'),...social('DeepSeek_AI')],
 openrouter:[status('status.openrouter.ai'),...social('OpenRouter')],
 vercel:[status('www.vercel-status.com','atom'),...social('vercel'),...social('rauchg',true)],
 'moonshotai-cn':[...kimi,{url:'https://status.moonshot.cn/api/v2/incidents.json',incidents:true}],moonshotai:kimi,
 'zhipuai-coding-plan':social('zai_org'),'zai-coding-plan':social('zai_org'),
 'qwen-cn':social('Alibaba_Qwen'),'qwen-sg':social('Alibaba_Qwen'),
 'minimax-cn':cn,'minimax-cn-coding-plan':cn,minimax:globalMini,'minimax-coding-plan':globalMini
}
export const backup:Source={author:'thsottiaux',mirror:true,
 url:'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=thsottiaux-bot.eurosky.social&limit=40'}
export const fallbacks=new Map<string,Source[]>()
for(const {author,url} of sources.codex){
 if(!author||!publicAuthors.some(name=>name===author)||!url.startsWith(primary))continue
 const rss={author,url:alternate+url.slice(primary.length)}
 fallbacks.set(url,author==='thsottiaux'?[backup,rss]:[rss])
}

export function planChange(text:string){
 const pricing=/pric(?:e|ing)|per month|\/month|\u4ef7\u683c|\u964d\u4ef7/i.test(text)
 if(pricing&&/\b(?:subscription|plans?|plus|pro|monthly)\b|\u5957\u9910|\u8ba2\u9605/i.test(text)&&!/tokens?|discount|promo|\u4fc3\u9500/i.test(text))return true
 return /\b(?:pricing (?:changes?|updates?)|price (?:cuts?|changes?|increases?|drops?|reductions?|updates?)|(?:new|updated|changing|introducing) (?:\w+ ){0,2}(?:subscription|plans?|usage limits?)|(?:increas\w*|doubl\w*|reduc\w*|higher) (?:\w+ ){0,3}(?:quota|limits?))\b|\u8c03\u4ef7|\u964d\u4ef7|\u5957\u9910\u8c03\u6574/i.test(text)
}

export function classify(text:string):Bulletin['kind']{
 // Recognize Chinese announcements as well as English posts.
 if(/\b(?:password reset|reset (?:your |the )?(?:password|settings)|factory reset)\b/i.test(text))return 'posts'
 if(/\b(?:usage limits?|rate limits?|quotas?|back to 100%|double usage|(?:double|2x|increased|higher) (?:your )?(?:weekly |daily )?limits?)\b|\breset(?:s|ting)?\b(?!\s+(?:password|settings))|\u91cd\u7f6e|\u989d\u5ea6/i.test(text))
  return /cancel|withdraw|correction|postponed|\u53d6\u6d88|\u66f4\u6b63/i.test(text)?'correction':'resetNews'
 if(planChange(text))return 'resetNews'
 if(/outage|degraded|incident|disruption|resolved|\u6545\u969c/i.test(text))return 'incident'
 const launch=/introducing|launch(?:ed|ing)?\b|releas(?:e|ed|ing)\b|now (?:available|live|open|supports?|in|on)|rolling out|available to|\u4e0a\u7ebf|\u53d1\u5e03|\u5f00\u653e/i.test(text)
 if(/context (?:window|length)|\d[km] context|reasoning (?:level|effort|mode)|fast mode|agent mode|multi.agent|subagents?|\u4e0a\u4e0b\u6587|\u63a8\u7406\u6a21\u5f0f|\u5feb\u901f\u6a21\u5f0f/i.test(text)&&(launch||/doubl|increas|expand|\u6269\u5c55/i.test(text)))return 'featureNews'
 if(launch&&/\bmodels?\b|\bgpt[- ]?\d|\b(?:claude|gemini|opus|sonnet|haiku|deepseek|kimi|glm|minimax)[ -]+(?:v?\d|[rmk]\d)|\u6a21\u578b/i.test(text)&&!/model picker|model selector|bug fix|price cuts?|pricing update/i.test(text))return 'releaseNews'
 return 'posts'
}

const parser=new XMLParser({ignoreAttributes:false,parseTagValue:false,processEntities:false})
function plain(s:unknown){
 return typeof s==='string'?s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/<[^>]*>/g,' ')
  .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ').trim().slice(0,1500):''
}
function incidentStage(value:unknown):IncidentStage|undefined{
 if(typeof value!=='string')return
 const stage=value.trim().toLowerCase()
 if(stage==='investigating'||stage==='identified'||stage==='monitoring'||stage==='resolved')return stage
}

// Only read the leading update header. Later paragraphs can quote earlier stages.
function reportedStage(entry:any){
 if(entry.status!==undefined)return incidentStage(entry.status)
 const content=entry.description??entry.content??entry.summary
 const raw=content?.['#text']??content
 if(typeof raw!=='string')return
 const header=raw.slice(0,512).replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim()
  .replace(/^<p>\s*/i,'').replace(/^<small>[^<]*<\/small>\s*<br\s*\/?>\s*/i,'')
 const label=/^<(strong|b)>\s*([a-z]+)\s*<\/\1>(?=\s*(?:[-–—]|<|$))/i.exec(header)
 if(label)return incidentStage(label[2])
 const line=header.split(/<\/p>|<br\s*\/?>|\n/i,1)[0].replace(/<\/?(?:strong|b)>/gi,'')
 const status=/^Status:\s*([a-z]+)\s*$/i.exec(line)
 return incidentStage(status?.[1])
}

export function parseFeed(source:Source,body:string,now:number):Bulletin[]{
 if(/<!DOCTYPE|<!ENTITY/i.test(body))throw Error('Unexpected document')
 const {author,mirror}=source
 const secondary=source.url.startsWith(alternate)
 const doc=mirror||source.incidents?JSON.parse(body):parser.parse(body)
 if(source.incidents){
  if(!Array.isArray(doc.incidents))throw Error('Invalid incidents')
  return doc.incidents.filter((i:any)=>/^[a-z0-9]+$/.test(i?.id)&&plain(i.name)&&Date.parse(i.updated_at)<=now+60000)
   .slice(0,50).map((i:any)=>({date:Date.parse(i.updated_at),kind:'incident',text:plain(i.name)+' · '+plain(i.status),
    stage:incidentStage(i.status),reply:false,url:'https://status.moonshot.cn/incidents/'+i.id}))
 }
 const entries=mirror?doc.feed:doc.rss?.channel?.item??doc.feed?.entry
 if(!entries)throw Error('Missing feed')
 const result:Bulletin[]=[]
 for(const entry of [entries].flat().slice(0,100)){
  const post=entry?.post
  const date=Date.parse(mirror?post?.record?.createdAt:author&&!source.official?
   entry?.pubDate||entry?.published||entry?.updated:entry?.updated||entry?.pubDate||entry?.published)
  if(!Number.isFinite(date)||date>now+60000)continue
  let url:string,reference:string|undefined
  const title=plain(entry.title?.['#text']??entry.title)
  let text=title
  if(source.official&&author){
   const link=originalLink(author,entry.link)
   if(!link||!title)continue
   const summary=plain(entry.description)
   text=summary&&summary!==title?title+' — '+summary:title
   const category=plain(entry.category)
   const classified=classify(text)
   const product=author==='Cursor'||author==='OpenAI'&&category==='Product'||
    author==='Gemini'&&/introducing|new |now |launch|rolling out|bringing|updates? to/i.test(title)
   const kind=classified==='releaseNews'||classified==='featureNews'||planChange(text)?classified:
     product?'featureNews':'posts'
   result.push({url:link,date,text,headline:title,kind,reply:false})
   continue
  }
  if(mirror){
   const key=/^at:\/\/did:plc:rcelwndiefenpjvnm6uood4t\/app\.bsky\.feed\.post\/([a-z0-9]+)$/.exec(post?.uri)
   if(!key)continue
   url='https://bsky.app/profile/did:plc:rcelwndiefenpjvnm6uood4t/post/'+key[1]
   text=plain(post.record.text)
   const parent=post.record.reply?.parent?.uri??post.record.embed?.record?.uri
   if(typeof parent==='string'&&/^at:\/\/did:plc:rcelwndiefenpjvnm6uood4t\/app\.bsky\.feed\.post\/[a-z0-9]+$/.test(parent)){
    reference='https://bsky.app/profile/did:plc:rcelwndiefenpjvnm6uood4t/post/'+parent.split('/').pop()
   }
  }else if(author){
   if(typeof entry.link!=='string'||typeof entry['dc:creator']!=='string')continue
   const match=(secondary?alternatePost:primaryPost).exec(entry.link)
   if(!match||match[1].toLowerCase()!==author.toLowerCase()||entry['dc:creator'].toLowerCase()!=='@'+author.toLowerCase())continue
   url='https://x.com/'+author+'/status/'+match[2]
   // Neither a community note nor a quoted post is a reset claim by this author.
   const raw=typeof entry.description==='string'?entry.description.replace(/<p>\s*<b>Community note:<\/b>[\s\S]*?<\/p>/gi,''):''
   const body=raw.split(/<blockquote\b/i,1)[0]
   text=plain(body)||(body===entry.description||!entry.description?title:"")
   const quoted=(secondary?alternateQuote:primaryQuote).exec(raw||text)
   if(quoted)reference='https://x.com/'+(quoted[1].toLowerCase()===author.toLowerCase()?author:quoted[1])+'/status/'+quoted[2]
  }else{
   const link=[entry.link].flat().map(l=>l?.['@_href']??l).find(l=>typeof l==='string'&&l.startsWith('https://'))
   if(!link)continue
   const target=new URL(link)
   if(target.origin!==new URL(source.url).origin||target.username||target.password)continue
   url=target.href
  }
  if(!text)continue
  const kind=author?classify(text):'incident'
  const stage=kind==='incident'&&!author?reportedStage(entry):undefined
  result.push({url,date,text,reference,kind,stage,reply:/^R to @/i.test(title)})
 }
 if(!result.length)throw Error('No valid entries')
 return result.sort((a,b)=>b.date-a.date)
}

export const readerHeaders={'User-Agent':'ArgusLens/0.1.0 (+https://github.com/PengyuW007/arguslens) RSS Reader',
 Accept:'application/rss+xml, application/xml;q=0.9'}

async function download(source:Source,request:typeof fetch,limited:(retry:string|null)=>void){
 const headers=source.url.startsWith(alternate)?readerHeaders:undefined
 const response=await request(source.url,{headers,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!response.ok||!response.body){
  if(response.status===429&&(source.url.startsWith(primary)||source.url.startsWith(alternate)))
   limited(response.headers.get('retry-after'))
  await response.body?.cancel()
  throw Error('Source unavailable')
 }
 let size=0
 const chunks=[]
 for await(const chunk of response.body){
  if((size+=chunk.length)>1024*1024)throw Error('Feed too large')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks).toString('utf8')
}

export function createIntelligence(request=fetch,now=Date.now){
 const cache=new Map<string,{at:number,next:number,failed:boolean,items:Bulletin[]}>()
 const pending=new Map<string,Promise<void>>()
 const cooldown=new Map<string,number>()
 const allowed=new Set<string>()
 async function update(src:Source){
  const last=cache.get(src.url)
  if(last&&last.next>now())return
  const origin=new URL(src.url).origin
  function limited(retry:string|null){
   const at=now()
   const until=retry&&/^\d+$/.test(retry)?at+Number(retry)*1000:Date.parse(retry??'')
   cooldown.set(origin,Math.max(cooldown.get(origin)??0,at+900000,Number.isSafeInteger(until)?until:0))
  }
  try{
   if((cooldown.get(origin)??0)>now())throw Error('Source rate limited')
   const items=parseFeed(src,await download(src,request,limited),now())
   // Keep recent reset threads when a busy reply feed rolls over.
   if(src.author&&last){
    const current=new Set(items.map(i=>i.url))
    const history=last.items.filter(i=>!current.has(i.url)&&now()-i.date<7*86400000)
    items.push(...history.slice(0,Math.max(0,200-items.length)))
   }
   // The alternate RSS channels advertise a 40-minute TTL.
   const interval=src.url.startsWith(alternate)?40*60000:300000
   cache.set(src.url,{items,at:now(),failed:false,next:now()+interval})
  }catch{
   const next=Math.max(cooldown.get(origin)??0,now()+(last?.failed?900000:300000))
   cache.set(src.url,{items:last?.items??[],at:last?.at??0,failed:true,next})
  }
 }
 // Cloud uploads share the latest source selection. A slow mirror must not stall quota sync.
 let current:(()=>Feed[])|undefined
 const initial=Promise.withResolvers<void>()
 async function snapshot(){
  const first=current?.()
  if(first?.some(feed=>feed.at)||first?.every(feed=>feed.paused))return first
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
   await Promise.race([initial.promise,new Promise<void>(resolve=>{timer=setTimeout(resolve,1500)})])
  }finally{clearTimeout(timer)}
  const result=current?.()
  if(result?.some(feed=>!feed.paused)&&!result.some(feed=>cache.has(feed.id)))return undefined
  return result
 }
 const checks=new Map<string,{at:number,count:number,incident?:string,resolved?:number}>()
 async function read(state:{savedKeys:Record<string,boolean>,meters:any[]},disabled:unknown):Promise<Feed[]>{
  const selected=new Map<Source,string[]>()
  const byUrl=new Map<string,Source>()
  for(const m of monitors){
   const meter=state.meters.find(x=>x.id===m.id)
   const local=m.auth!=='key'
   const connected=local?meter?.rows?.length&&!meter.error:state.savedKeys[m.id]
   const failed=meter?.error&&meter.at>now()-120000&&meter.at<=now()&&
    (local?['codexUnavailable','harnessUnavailable','clientUnavailable'].includes(meter.error):connected&&!['invalidKey','permissionDenied','noKey'].includes(meter.error))
   if(!failed)checks.delete(m.id)
   else{
    const prior=checks.get(m.id)
    if(!prior||!prior.resolved&&meter.at>prior.at)checks.set(m.id,{...prior,at:meter.at,count:(prior?.count??0)+1})
   }
   const check=checks.get(m.id)
   const showStatus=check&&check.count>=2&&(!check.resolved||now()-check.resolved<=300000)
   for(const src of sources[m.id]){
    if(!(src.author?connected:showStatus))continue
    const key=byUrl.get(src.url)??src
    byUrl.set(src.url,key)
    selected.set(key,[...(selected.get(key)??[]),m.id])
   }
  }
  const enabled=(src:Source)=>!Array.isArray(disabled)||(!disabled.includes('*')&&!disabled.includes(src.url))
  const list=[...selected.keys()].filter(src=>enabled(src)&&(src.author||selected.get(src)!.some(id=>!checks.get(id)?.resolved)))
  // Recheck queued work after a pause or account change, even during a previous poll.
  allowed.clear()
  for(const src of list){
   allowed.add(src.url)
   for(const other of fallbacks.get(src.url)??[])if(enabled(other))allowed.add(other.url)
  }
  function refresh(src:Source){
   if(!allowed.has(src.url))return
   const running=pending.get(src.url)
   if(running)return running
   const job=update(src).finally(()=>pending.delete(src.url))
   pending.set(src.url,job)
   return job
  }
  function entry(src:Source,ids:string[]):Feed{
   const data=cache.get(src.url)
   return {id:src.url,ids,author:src.author,official:src.official,paused:!enabled(src),mirror:src.mirror,
    at:data?.at??0,failed:data?.failed??true,items:enabled(src)?data?.items??[]:[]}
  }
  function alternatives(){
   const result=new Map<Source,string[]>()
   for(const src of list){
    if(!cache.get(src.url)?.failed)continue
    for(const other of fallbacks.get(src.url)??[])result.set(other,selected.get(src)!)
   }
   return result
  }
  current=()=>[...selected,...alternatives()].flatMap(([src,ids])=>src.author?[entry(src,ids)]:[])
  async function poll(queue:Source[]){
   async function worker(){while(queue.length)await refresh(queue.shift()!)}
   await Promise.all([worker(),worker(),worker(),worker()])
  }
  await poll([...list].sort((a,b)=>Number(!!b.official)-Number(!!a.official)))
  const extra=alternatives()
  await poll([...extra.keys()].filter(enabled))
  initial.resolve()
  const feeds:Feed[]=[]
  for(const [src,ids] of [...selected,...extra]){
   const data=cache.get(src.url)
   if(!src.author){
    if(!enabled(src)||!data||data.failed)continue
    for(const id of ids){
     const check=checks.get(id)
     if(!check||check.count<2)continue
     // A resolved entry supersedes older updates for the same incident.
     const latest=new Map<string,Bulletin>()
     for(const item of data.items){
      if(item.date>now()-7*86400000&&item.date>(latest.get(item.url)?.date??0))latest.set(item.url,item)
     }
     const reports=[...latest.values()].filter(i=>i.stage).sort((a,b)=>b.date-a.date)
     const previous=reports.find(i=>i.url===check.incident)
     const report=check.resolved?previous:reports.find(i=>i.stage!=='resolved')??previous
     if(!report)continue
     if(report.stage!=='resolved')check.incident=report.url
     else check.resolved??=now()
     feeds.push({id:src.url,ids:[id],at:data.at,failed:false,items:[report]})
    }
    continue
   }
   feeds.push(entry(src,ids))
  }
  return feeds
 }
 function link(url:unknown){
  for(const data of cache.values())for(const item of data.items)if(item.url===url)return item.url
 }
 return {read,link,snapshot,invalidate(){current=undefined;allowed.clear()}}
}
