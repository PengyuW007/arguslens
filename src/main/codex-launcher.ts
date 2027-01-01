// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import fs from 'node:fs'
import {managedBinary} from './client-install.ts'
import {delimiter,isAbsolute,join,relative,sep} from 'node:path'

export type Command={exe:string,env:NodeJS.ProcessEnv,bundled?:boolean}

// Ignore UNC, device and drive-relative paths before doing any filesystem I/O.
export function localPath(path:string){
  return isAbsolute(path)&&!/^[/\\]{2}/.test(path)&&
    (process.platform!=='win32'||/^[a-z]:[/\\]/i.test(path))
}

export function executable(path:string){
  try{
    if(!localPath(path))return false
    fs.accessSync(path,fs.constants.X_OK)
    const target=fs.realpathSync(path)
    if(!localPath(target)||!fs.statSync(target).isFile())return false
    // A case-insensitive lookup can find the desktop GUI. Only the bundled
    // CodexCLI helper is allowed inside an app's MacOS directory.
    return !/\.app[/\\]Contents[/\\]MacOS[/\\]/i.test(target)||
      /[/\\](ChatGPT|Codex)\.app[/\\]Contents[/\\]Resources[/\\]codex-cli[/\\]CodexCLI\.app[/\\]Contents[/\\]MacOS[/\\]codex$/i.test(target)
  }catch{return false}
}

export function macCodex(home:string,env:NodeJS.ProcessEnv):Command|undefined{
  const dirs=['/Applications']
  if(localPath(home))dirs.push(join(home,'Applications'))
  for(const dir of dirs)for(const app of ['ChatGPT.app','Codex.app']){
    const resources=join(dir,app,'Contents/Resources')
    for(const relative of ['codex-cli/bin/codex','codex-cli/CodexCLI.app/Contents/MacOS/codex','codex']){
      const exe=join(resources,relative)
      if(executable(exe))return {exe,env,bundled:true}
    }
  }
}

// The Windows npm shim needs a shell. Resolve only the matching native
// optional dependency and reject links in the package tree.
function npmCodex(appData:string){
  const arch=process.arch
  if(!localPath(appData)||(arch!=='x64'&&arch!=='arm64'))return
  const root=join(appData,'npm')
  const owner='@openai/codex'
  const base=join(root,'node_modules',owner)
  function regular(path:string){
    let dir=root
    for(const part of relative(root,path).split(sep).slice(0,-1)){
      dir=join(dir,part)
      if(!fs.lstatSync(dir).isDirectory())throw Error()
    }
    const info=fs.lstatSync(path)
    if(!info.isFile()||!info.size)throw Error()
    return info
  }
  function manifest(dir:string){
    const path=join(dir,'package.json')
    if(regular(path).size>1024*1024)throw Error()
    return JSON.parse(fs.readFileSync(path,'utf8'))
  }
  try{
    if(!fs.lstatSync(root).isDirectory())return
    const parent=manifest(base)
    if(parent.name!==owner||typeof parent.version!=='string'||!parent.version)return
    const name=owner+'-win32-'+arch
    const dir=join(base,'node_modules',name)
    const child=manifest(dir)
    const alias=child.name===owner&&child.version===parent.version+'-win32-'+arch
    const direct=child.name===name&&child.version===parent.version
    const expected=alias?'npm:'+owner+'@'+child.version:child.version
    if((!alias&&!direct)||parent.optionalDependencies?.[name]!==expected)return
    if(child.os?.length!==1||child.os[0]!=='win32'||child.cpu?.length!==1||child.cpu[0]!==arch)return
    const target=arch==='x64'?'x86_64':'aarch64'
    const exe=join(dir,'vendor',target+'-pc-windows-msvc','bin/codex.exe')
    regular(exe)
    if(executable(exe))return exe
  }catch{return}
}

// Shared by installation hints, sign-in and quota checks. The Store lookup
// belongs to the actual check and never runs while opening the provider list.
export function localCodex(home:string,env:NodeJS.ProcessEnv,platform=process.platform):Command|undefined{
  function managed(){
    const exe=localPath(home)&&managedBinary(home,'codex',platform)
    if(exe&&executable(exe))return {exe,env}
  }
  const windows=platform==='win32'
  const path=env.PATH||(windows?env.Path:'')||''
  const inherited=path.split(windows?';':delimiter).map(bin=>windows?bin.replace(/^"([^"]+)"$/,'$1'):bin).filter(localPath)
  const local=localPath(home)?[join(home,'.local/bin')]:[]
  if(windows){
    const vendor=env.APPDATA&&npmCodex(env.APPDATA)
    if(vendor)return {exe:vendor,env}
    if(env.LOCALAPPDATA&&localPath(env.LOCALAPPDATA))local.push(join(env.LOCALAPPDATA,'Microsoft/WinGet/Links'))
    for(const bin of [...inherited,...local]){
      const exe=join(bin,'codex.exe')
      if(executable(exe))return {exe,env}
    }
    return managed()
  }
  function command(bin:string,requireNode=false){
    const exe=join(bin,'codex')
    if(!executable(exe))return
    // npm launchers use /usr/bin/env node, even when invoked by absolute path.
    const node=executable(join(bin,'node'))
    if(!node&&requireNode)return
    const bins=[...(node?[bin]:[]),...inherited,'/usr/bin','/bin']
    return {exe,env:{...env,PATH:[...new Set(bins)].join(delimiter)}}
  }
  for(const bin of new Set(['/opt/homebrew/bin','/usr/local/bin',...local,...inherited])){
    const found=command(bin)
    if(found)return found
  }
  const candidates=env.NVM_BIN&&localPath(env.NVM_BIN)?[env.NVM_BIN]:[]
  for(const root of new Set([env.NVM_DIR,localPath(home)&&join(home,'.nvm')])){
    if(!root||!localPath(root))continue
    const versions=join(root,'versions/node')
    let names:string[]
    try{names=fs.readdirSync(versions)}catch{continue}
    const sorted=names.filter(n=>/^v\d+\.\d+\.\d+$/.test(n)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
    candidates.push(...sorted.map(name=>join(versions,name,'bin')))
  }
  for(const bin of candidates){
    const found=command(bin,true)
    if(found)return found
  }
  return (platform==='darwin'?macCodex(home,env):undefined)??managed()
}
