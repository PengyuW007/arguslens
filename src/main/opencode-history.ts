// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {statSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

// Missing and uninitialized stores are normal. Preserve access and schema errors.
export function openHistory(file:string){
 if(!file||!statSync(file,{throwIfNoEntry:false}))return
 const db=new DatabaseSync(file,{readOnly:true})
 try{
   db.exec('BEGIN')
   if(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' LIMIT 1").get())return db
 }catch(error){
   db.close()
   throw error
 }
 db.close()
}

export function historyError(error:unknown){
 if(error instanceof SyntaxError)return 'invalidHistory'
 if(error instanceof Error&&/no such (table|column):/.test(error.message))return 'historySchema'
 const code=(error as NodeJS.ErrnoException)?.code
 return code?.startsWith('ERR_SQLITE_')||(error as NodeJS.ErrnoException)?.syscall==='stat'?'dbError':'historyFailed'
}
