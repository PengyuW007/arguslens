import test from 'node:test'
import assert from 'node:assert/strict'
import {createIntelligence,sources,parseFeed,classify} from '../src/main/intelligence.ts'
import {monitors} from '../src/shared/connections.ts'

const now=Date.UTC(2026,11,22)
const date=new Date(now).toUTCString()
const rss='<rss><channel><item><title>R to @example: Reset</title><dc:creator>@thsottiaux</dc:creator>'+
 '<description><![CDATA[<p>Reset tomorrow</p>]]></description><pubDate>'+date+'</pubDate>'+
 '<link>https://teapawt.net/thsottiaux/status/1234567890123456789</link></item></channel></rss>'
const state={meters:[{id:'codex',rows:[{}]}],savedKeys:{}}
test('match every monitor and keep personal sources separate from API-only accounts',async()=>{
 for(const {id} of monitors)assert.ok(sources[id]?.length)
 assert.equal(sources['openai-api'].some(s=>s.author==='thsottiaux'),false)
 const news=createIntelligence(async()=>assert.fail('Unexpected network request'))
 assert.deepEqual(await news.read({meters:[{id:'codex',error:'codexLogin'}],savedKeys:{}},[]),[])
 assert.ok((await news.read(state,['*'])).every(f=>!f.items.length))
})
test('check authors, canonical links, times, markup and service origins',()=>{
 const src=sources.codex[0]
 const [post]=parseFeed(src,rss,now)
 assert.equal(post.url,'https://x.com/thsottiaux/status/1234567890123456789')
 assert.equal(post.reply,true)
 assert.equal(post.kind,'resetNews')
 assert.equal(post.text,'Reset tomorrow')
 const quoted=rss.replace('<p>Reset tomorrow</p>','<p>Thanks</p><hr/><blockquote>Reset tomorrow</blockquote>')
 assert.equal(parseFeed(src,quoted,now)[0].kind,'posts')
 assert.throws(()=>parseFeed(src,rss.replace('@thsottiaux','@fake'),now))
 assert.throws(()=>parseFeed(src,rss.replace('teapawt.net','example.com'),now))
 assert.throws(()=>parseFeed(src,rss,now-120000))
 assert.throws(()=>parseFeed(src,'<!DOCTYPE xml>'+rss,now))
 const atom='<feed><entry><title>Outage</title><updated>'+date+'</updated><link href="https://status.claude.com/incidents/test"/></entry></feed>'
 assert.equal(parseFeed(sources.anthropic[0],atom,now)[0].kind,'incident')
 assert.throws(()=>parseFeed(sources.anthropic[0],atom.replace('claude.com','example.org'),now))
 assert.equal(classify('Correction: reset cancelled'),'correction')
 // Recognize a Chinese quota reset announcement.
 assert.equal(classify('\u989d\u5ea6\u91cd\u7f6e'),'resetNews')
})
test('poll once, retain stale posts on failure and try the separate mirror',async()=>{
 let at=now
 const calls=[]
 const news=createIntelligence(async(url,options)=>{
  calls.push(url)
  assert.equal(options.redirect,'error')
  assert.equal(options.credentials,'omit')
  if(url.startsWith('https://public.api.bsky.app/'))return Response.json({feed:[{post:{
   uri:'at://did:plc:rcelwndiefenpjvnm6uood4t/app.bsky.feed.post/abc123',record:{createdAt:date,text:'Reset tomorrow'}}}]})
  if(at!==now)throw Error()
  return new Response(rss)
 },()=>at)
 const [first]=await Promise.all([news.read(state,[]),news.read(state,[])])
 assert.equal(calls.length,sources.codex.length)
 assert.equal(first.filter(f=>f.items.length).length,2)
 assert.ok(news.link(first[0].items[0].url))
 assert.equal(news.link('https://example.com'),undefined)
 at+=300001
 const next=await news.read(state,[])
 assert.ok(next[0].failed&&next[0].items.length)
 assert.ok(next.some(f=>f.mirror&&f.items.length))
})
