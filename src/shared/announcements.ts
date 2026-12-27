// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type {Bulletin,Feed} from './ipc.ts'

export type Article=Bulletin & {feed:Feed}
type Plan={history:Article[],at?:number,originalAt?:number,by:boolean,cancelled:boolean,reportedComplete:boolean}
export type Story=Article & {plan?:Plan}
const minute=60000,day=1440*minute
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const fixed:Record<string,number>={UTC:0,GMT:0,Z:0,PST:-8,PDT:-7,MST:-7,MDT:-6,EST:-5,EDT:-4,CDT:-5,JST:9,KST:9,CET:1,CEST:2}
const regions:Record<string,string>={PT:'America/Los_Angeles',ET:'America/New_York',CT:'America/Chicago',MT:'America/Denver'}
const zoneName=/(?:utc|gmt)(?:\s*[+-]\d{1,2}(?::?\d\d)?)?|[pmec][sd]?t|jst|kst|cest|cet/
const clockPart=/\d{1,2}(?::\d\d)?(?:\s*(?:am|pm))?/
const clockWithZone='('+clockPart.source+')(?:\\s*('+zoneName.source+'))?'
const movedTime=new RegExp('\\bfrom\\s+'+clockWithZone+'\\s+to\\s+'+clockWithZone+'\\b')
function offsets(zone:string,at:number){
 if(Object.hasOwn(fixed,zone))return [fixed[zone]*60]
 if(Object.hasOwn(regions,zone)){
  const format=new Intl.DateTimeFormat('en-US',{timeZone:regions[zone],timeZoneName:'longOffset'})
  const name=format.formatToParts(at).find(p=>p.type==='timeZoneName')!.value
  return offsets(name,at)
 }
 const parts=/^(?:UTC|GMT)?([+-])(\d{1,2})(?::?(\d\d))?$/.exec(zone)
 if(!parts||Number(parts[3])>=60)return []
 const total=Number(parts[2])*60+Number(parts[3]||0)
 return total>840?[]:[parts[1]==='-'?-total:total]
}

// Resolve wall times in the publisher's zone. Skip missing or repeated DST hours.
function instant(wall:number,zone:string){
 const possible=new Set([wall-day,wall,wall+day].flatMap(at=>offsets(zone,at)))
 const valid=[...possible].filter(off=>offsets(zone,wall-off*minute)[0]===off)
 if(valid.length===1)return wall-valid[0]*minute
}

export function announcementTime(input:string,published:number,previous?:number,original=false){
 // Normalize Chinese time labels before matching English and numeric formats.
 let text=input.toLowerCase().replace(/https?:\/\/\S+/g,' ').replace(/\u660e\u5929/g,' tomorrow ').replace(/\u4eca\u5929/g,' today ')
  .replace(/\u5317\u4eac\u65f6\u95f4/g,' utc+8 ').replace(/\u70b9/g,':00 ')
  .replace(/(\d{4})\u5e74(\d{1,2})\u6708(\d{1,2})\u65e5/g,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')+' ')
  .replace(/\bpacific time\b/g,'pt').replace(/\beastern time\b/g,'et')
  .replace(/\u4e0b\u5348\s*(\d{1,2}):(\d\d)/g,' $1:$2 pm ')
  .replace(/\u4e0a\u5348\s*(\d{1,2}):(\d\d)/g,' $1:$2 am ')
  .replace(/(?:\u4ece|\u539f\u5b9a)\s*(?:\u4e2d\u5348)?\s*(\d{1,2}:\d\d\s*(?:am|pm)?)\s*[,\uff0c]?\s*\u63d0\u524d(?:\u5230|\u81f3)\s*/,' from $1 to ')
 // Keep the source clock for matching a particular provider window. A single
 // trailing zone applies to both clocks in "moved from 12:00 to 11:00 UTC".
 const move=movedTime.exec(text)
 if(move&&revision.test(input)){
  const [,from,fromZone,to,toZone]=move
  const zone=original?fromZone??toZone:toZone??fromZone
  text=text.replace(move[0],(original?from:to)+' '+(zone??'')+' ')
 }else if(original)return
 const relative=/\bin\s+(\d{1,3})\s*(hours?|hrs?|minutes?|mins?)\b(?:\s+(?:and\s+)?(\d+)\s*min(?:ute)?s?)?/.exec(text)
 if(relative&&/\b(?:or|to)\s+\d/.test(text))return
 if(relative&&!/\d:\d|\d\s*[ap]m/.test(text))return published+(Number(relative[1])*(relative[2][0]==='h'?60:1)+Number(relative[3]||0))*minute
 const zones=[...text.matchAll(new RegExp('\\b('+zoneName.source+')\\b|(?<=\\d)(z|[+-]\\d\\d:\\d\\d)\\b','g'))]
 if(zones.length!==1)return
 const clockText=text.replace(zones[0][0],' ')
 const clocks=[...clockText.matchAll(/(?:^|[^\d:])(\d{1,2})(?::(\d\d)(?::(\d\d))?)?\s*(am|pm)?(?=\s|[.,!?)]|$)/g)]
  .filter(m=>m[2]||m[4])
 if(clocks.length!==1)return
 const zone=(zones[0][1]||zones[0][2]).toUpperCase().replace(/\s/g,'')
 const offset=offsets(zone,published)[0]
 if(offset===undefined)return
 const [,hour,min='0',sec='0',period]=clocks[0]
 if(+min>59||+sec>59||(period?+hour<1||+hour>12:+hour>23))return
 const h=period?+hour%12+(period==='pm'?12:0):+hour
 const base=new Date(published+offset*minute)
 const iso=/\b(\d{4})-(\d\d)-(\d\d)/.exec(text)
 const named=/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/.exec(text)
 const dates=text.match(/\b(?:today|tomorrow|tonight)\b/g)??[]
 if(Number(!!iso)+Number(!!named)+dates.length>1)return
 let wall:number
 if(iso||named){
  const year=Number(iso?.[1]||named?.[3]||base.getUTCFullYear())
  const month=iso?+iso[2]-1:months.indexOf(named![1])
  const date=Number(iso?.[3]||named?.[2])
  wall=Date.UTC(year,month,date,h,+min,+sec)
  const check=new Date(wall)
  if(check.getUTCMonth()!==month||check.getUTCDate()!==date||check.getUTCFullYear()!==year)return
 }else{
  if(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|next (?:week|month|day)|yesterday)\b|\d\/\d/.test(text))return
  if(!dates.length&&previous){
   const prior=offsets(zone,previous)[0]
   base.setTime(previous+prior*minute)
  }
  wall=base.setUTCHours(h,+min,+sec,0)+(dates[0]==='tomorrow'?day:0)
 }
 const result=instant(wall,zone)
 if(result!==undefined&&result>=published)return result
}

const reset=/\breset(?:s|ting)?\b|\u91cd\u7f6e/i
const cancel=/\b(?:cancel(?:l?ed|l?ing)?|withdrawn|retracted|called off|no reset|won't reset|will not reset)\b|\u64a4\u56de|\u53d6\u6d88/i
const revision=/\b(?:correction|corrected|actually|instead|rescheduled|postponed|delayed|moved|updated?|clarification|pushed back|brought forward|earlier)\b|\u66f4\u6b63|\u63a8\u8fdf|\u6539\u4e3a|\u63d0\u524d/i
// A new round may quote the previous post, even after its deadline.
const another=/\b(?:(?:second|2nd|another|additional|one more|new|extra|next) (?:\w+ ){0,4}reset|reset(?:ting|s)? (?:\w+ ){0,6}(?:again|a second time|once more|twice)|round (?:two|2))\b|\u7b2c\u4e8c\u6b21|\u518d\u6b21/i
const complete=/\b(?:back to 100%|reset (?:landed|(?:has |is |was )?completed?|is live|is done))|\u5df2\u91cd\u7f6e/i

export function additionalReset(text:string){
 return another.test(text)&&reset.test(text)&&!/(?:correction|cancel|postpon|delay|reschedul|withdraw|completed)/i.test(text)
}

// Rebuild oldest first so discovery order never overrides publication order.
export function stories(items:Article[]):Story[]{
 // Collapse copies before threading so replies to a mirror still resolve.
 const originals=new Map<string,Article>()
 const aliases=new Map<string,string>()
 const identity=(p:Article)=>JSON.stringify([p.feed.author,p.date,p.text.trim()])
 for(const p of items)if(!p.feed.mirror)originals.set(identity(p),p)
 for(const p of items)if(p.feed.mirror){
  const original=originals.get(identity(p))
  if(!original)continue
  if(original.feed.failed&&!p.feed.failed)aliases.set(original.url,p.url)
  else aliases.set(p.url,original.url)
 }
 const result=new Map<string,Story>()
 const roots=new Map<string,string>()
 for(const item of [...items].sort((a,b)=>a.date-b.date)){
  if(aliases.has(item.url)||roots.has(item.url))continue
  const author=item.feed.author
  const put=()=>result.set(item.url,item)
  if(item.feed.official||!author||/\b(?:password reset|reset (?:your |the )?(?:password|settings)|factory reset)\b/i.test(item.text)){put();continue}
  const text=item.text
  const independent=additionalReset(text)
  const linked=!independent&&item.reference&&roots.get(aliases.get(item.reference)??item.reference)
  if(/^[^.!]*\?|not cancel|never reset|already reset/i.test(text)){put();continue}
  const stop=cancel.test(text)||complete.test(text)
  const change=stop||revision.test(text)
  const related=(story:Story)=>story.feed.author===author&&story.feed.ids.some(id=>item.feed.ids.includes(id))
  let root=linked||undefined
  if(root&&!related(result.get(root)!))root=undefined
  const timeChange=/^(?:@\w+\s+)*(?:correction|actually|rescheduled|postponed|moved|\u66f4\u6b63)/i.test(text)&&/\d/.test(text)
  const shortReply=item.reply&&/^(?:@\w+\s+)*(?:cancelled|canceled|postponed|withdrawn)[.!]?$/i.test(text)
  if(!independent&&!root&&!item.reference&&change&&(reset.test(text)||complete.test(text)||shortReply||timeChange)){
   const candidates=[...result].filter(([,s])=>related(s)&&s.plan&&!s.plan.cancelled&&
    item.date>s.date&&item.date-s.date<=2*day&&(!s.plan.at||item.date<=s.plan.at+3600000))
   if(candidates.length===1)root=candidates[0][0]
  }
  const old=root?result.get(root)?.plan:undefined
  if(!old&&(!reset.test(text)||stop)){put();continue}
  if(old?.cancelled&&!stop&&!revision.test(text)){put();continue}
  const at=stop?undefined:announcementTime(text,item.date,old?.at)
  if(old&&!change&&(!item.reply||at===undefined)){put();continue}
  const id=root||item.url
  const originalAt=old?old.originalAt:at&&revision.test(text)?announcementTime(text,item.date,undefined,true):undefined
  const plan={history:[...(old?.history??[]),item],at,originalAt,cancelled:stop,reportedComplete:complete.test(text),
   by:/\b(?:by|before|no later than)\b/i.test(text)}
  roots.set(item.url,id)
  result.set(id,{...item,kind:old?'correction':'resetNews',plan})
 }
 return [...result.values()].sort((a,b)=>b.date-a.date)
}

export function publicCodexReset(story:Story){
 if(!story.plan||story.feed.author!=='thsottiaux'||!story.feed.ids.includes('codex'))return false
 const text=story.plan.history.map(p=>p.text).join(" ")
 return !/\b(?:api|billing cycle|password|settings)\b/i.test(text)&&(/\bcodex\b/i.test(text)||!/\bchatgpt\b/i.test(text))
}

export function countdown(at:number,now:number){
 const total=Math.max(0,Math.ceil((at-now)/1000))
 return [Math.floor(total/3600),Math.floor(total/60)%60,total%60].map(n=>String(n).padStart(2,'0')).join(':')
}

export function reminder(story:Story,now:number){
 const plan=story.plan
 if(story.date>now||plan?.history.some(p=>p.feed.failed||p.feed.paused))return 'off'
 if(plan?.cancelled)return 'off'
 return reminderPhase(story.date,plan?.at,now)
}

// A synced forecast can arrive before its public post. Use the same phase for both.
export function reminderPhase(published:number,at:number|undefined,now:number){
 if(at){
  const left=at-now
  if(left<=0)return 'off'
  if(left<=30*minute)return 'due'
  if(left<=day)return 'news'
 }
 return now-published<day?'news':'off'
}
