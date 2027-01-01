// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {clientModelIds} from '../src/main/optional-clients.ts'

const grok={
  '--version':'grok 2.0.31 (abc, public 1.0.122) [unified]',
  '--help':'Commands:\n  models         List available models and exit\n  usage          Print usage\nOptions:\n',
  models:'Private banner\nAvailable models:\n  * grok-4.7 (default)\n    grok-4.6\n    grok-4.7\n'
}
const muse={
  '--version':'Muse Code 1.4.24-R9000.1',
  '--help':'Commands:\r\n  exec             Run one prompt non-interactively\r\n  usage            Show your subscription allowance\r\n',
  'exec --help':'Usage: muse exec [OPTIONS] [PROMPT]\nOptions:\n      --list-models\n          List discoverable model IDs for the selected provider and exit\n',
  'exec --list-models':'muse-ember-1.1\r\nmuse-spark-1.2\r\nmuse-ember-1.1\r\n'
}

function fixture(t,id,installed=true){
  const home=mkdtempSync(join(tmpdir(),'argus-client-models-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const bin=join(home,'.local','bin')
  const binary=join(bin,(id==='grok'?'grok':'muse')+(process.platform==='win32'?'.exe':''))
  mkdirSync(bin,{recursive:true})
  if(installed)writeFileSync(binary,'fixture',{mode:0o700})
  const paths={home,appData:home,env:{PATH:'',GROK_MODELS_LIST_URL:'private',XAI_API_KEY:'private',
    MUSE_PROFILE:'private',META_API_KEY:'private',CURSOR_ACCESS_TOKEN:'private'}}
  const calls=[]
  const replies={...(id==='grok'?grok:muse)}
  function read(current=()=>true){
    calls.length=0
    return clientModelIds(id,paths,current,async(file,args,options)=>{
      calls.push({file,args,options})
      const reply=replies[args.join(' ')]
      if(reply instanceof Error)throw reply
      return typeof reply==='string'?{stdout:reply}:reply
    })
  }
  return {binary,paths,calls,replies,read}
}

test('read only first-party IDs from supported CLI catalogs without passing a prompt or inherited credentials',async t=>{
  for(const [id,expected,args] of [
    ['grok',['grok-4.7','grok-4.6'],[['--version'],['--help'],['models']]],
    ['meta-muse',['muse-ember-1.1','muse-spark-1.2'],[['--version'],['--help'],['exec','--help'],['exec','--list-models']]]
  ]){
    const {binary,paths,calls,replies,read}=fixture(t,id)
    replies['--version']={stdout:'',stderr:'\x1b[32m'+replies['--version']+'\x1b[0m'}
    assert.deepEqual(await read(),expected)
    assert.deepEqual(calls.map(c=>c.args),args)
    for(const {file,options,args:command} of calls){
      assert.equal(file,binary)
      if(command.includes('--list-models')){
        assert.notEqual(options.cwd,paths.home)
        assert.equal(existsSync(options.cwd),false)
      }else assert.equal(options.cwd,paths.home)
      assert.ok(!options.shell&&options.windowsHide)
      assert.ok(options.timeout>0&&options.timeout<=5000)
      assert.ok(options.maxBuffer>0&&options.maxBuffer<=65536)
      assert.doesNotMatch(JSON.stringify(options.env),/XAI_API_KEY|META_API_KEY|MUSE_PROFILE|CURSOR_ACCESS_TOKEN|GROK_MODELS_LIST_URL/)
      assert.equal(options.env.MUSE_LOGIN,'0')
      assert.equal(options.env.MUSE_NO_AUTO_UPDATE,'1')
      assert.equal(options.env.GROK_DISABLE_AUTOUPDATER,'1')
    }
    assert.equal(paths.env.XAI_API_KEY,'private')
  }
})

test('Muse uses a new empty workspace and removes it even if the catalog fails',async t=>{
  const {paths}=fixture(t,'meta-muse')
  let workspace,entries
  const result=await clientModelIds('meta-muse',paths,()=>true,async(_,args,{cwd})=>{
    if(args.includes('--list-models')){
      workspace=cwd
      entries=readdirSync(cwd)
      throw Error('synthetic failure')
    }
    return {stdout:muse[args.join(' ')]}
  })
  assert.deepEqual(result,[])
  assert.deepEqual(entries,[])
  assert.notEqual(workspace,paths.home)
  assert.equal(existsSync(workspace),false)
})

test('never turn an unsupported catalog command or option into a prompt',async t=>{
  for(const id of ['grok','meta-muse']){
    const missing=fixture(t,id,false)
    assert.deepEqual(await missing.read(),[])
    assert.deepEqual(missing.calls,[])
    const {calls,replies,read}=fixture(t,id)
    const command=id==='grok'?'models':'exec'
    const version=replies['--version']
    for(const unsupported of ['unknown 2.0.31','1.4.23-R9000.2',id==='grok'?'3.0.0':'1.3.30']){
      replies['--version']=unsupported
      assert.deepEqual(await read(),[])
      assert.deepEqual(calls.map(c=>c.args),[['--version']])
    }
    replies['--version']=version
    replies['--help']='Commands:\n  '+command+'-extra  Print '+command+'\n      '+command+'  Description\nOptions:\n  '+command
    assert.deepEqual(await read(),[])
    assert.deepEqual(calls.map(c=>c.args),[['--version'],['--help']])
    if(id==='meta-muse'){
      replies['--help']=muse['--help']
      replies['exec --help']='Options:\n  --list-models-extra  Use --list-models\nExamples:\n  --list-models'
      assert.deepEqual(await read(),[])
      assert.deepEqual(calls.map(c=>c.args),[['--version'],['--help'],['exec','--help']])
    }
  }
})

test('discard tool errors, malformed output and unrecognized deployment names',async t=>{
  const g=fixture(t,'grok')
  for(const output of ['grok-4.7','Available models:\n  * grok-4.7 (private)','Available models:\n  grok-private',
    grok.models+grok.models,grok.models+'  user@example.test\n','x'.repeat(65536)+'\n'+grok.models,Object.assign(Error('private'),{killed:true})]){
    g.replies.models=output
    assert.deepEqual(await g.read(),[])
  }
  const m=fixture(t,'meta-muse')
  for(const output of ['muse-private','muse-spark-1.2\nprivate/secret','muse-spark-1.2 extra','muse-spark-1.2\n'.repeat(129)]){
    m.replies['exec --list-models']=output
    assert.deepEqual(await m.read(),[])
  }
  m.replies['exec --list-models']='muse-ember-1.1\nmuse-private\ngrok-4.7'
  assert.deepEqual(await m.read(),['muse-ember-1.1'])
})

test('stop before each probe and discard the final result when monitoring changes',async t=>{
  for(const id of ['grok','meta-muse']){
    const {read,calls,replies}=fixture(t,id)
    const total=Object.keys(replies).length
    for(let stop=0;stop<total*2;stop++){
      let checks=0
      assert.deepEqual(await read(()=>checks++<stop),[])
      assert.equal(calls.length,Math.ceil(stop/2))
    }
  }
})
