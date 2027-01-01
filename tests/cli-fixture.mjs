// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {ChildProcess} from 'node:child_process'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Windows cannot launch a script by its shebang. Redirect only the fixture's
// executable at the final spawn so execFile and spawn keep their real pipes,
// environment, working directory, arguments and exit handling.
export function cliFixture(t,prefix){
  const home=mkdtempSync(join(tmpdir(),prefix))
  const closed=[]
  const scripts=new Map()
  t.after(async()=>{
    // Windows keeps the working directory open until the child exits.
    await Promise.all(closed)
    rmSync(home,{recursive:true,force:true})
  })
  if(process.platform==='win32'){
    const spawn=ChildProcess.prototype.spawn
    t.mock.method(ChildProcess.prototype,'spawn',function(options){
      const file=scripts.get(options.file)
      if(!file&&options.file===join(process.env.SystemRoot,'System32','tar.exe'))return spawn.call(this,options)
      if(!file)throw Error('Unexpected CLI launch')
      const args=[process.execPath,file,...options.args.slice(1)]
      const result=spawn.call(this,{...options,file:process.execPath,args})
      closed.push(new Promise(resolve=>this.once('close',resolve)))
      return result
    })
  }
  function install(name,body,bin=join(home,'.local/bin')){
    mkdirSync(bin,{recursive:true})
    const file=join(bin,name)
    const update=source=>writeFileSync(file,'#!'+process.execPath+'\n'+source,{mode:0o700})
    update(body)
    if(process.platform==='win32'){
      writeFileSync(file+'.exe','')
      scripts.set(file+'.exe',file)
    }
    return update
  }
  return {home,install}
}
