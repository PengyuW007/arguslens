// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import * as fs from 'node:fs'
import {dirname,join} from 'node:path'

export const read=(f:string)=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
export function atomic(f:string,s:string){
 fs.mkdirSync(dirname(f),{recursive:true})
 const tmp=f+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,s,{mode:0o600})
 fs.renameSync(tmp,f)
}

export function userFiles(root:string){
 const path=(f:string)=>join(root,f)
 const put=(n:string,v:any)=>atomic(path(n),JSON.stringify(v))
 function get(n:string){try{return JSON.parse(read(path(n)))}catch{return {}}}
 return {path,put,get}
}
