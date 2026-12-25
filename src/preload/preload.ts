// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {contextBridge,ipcRenderer} from 'electron'
import {channels} from '../shared/ipc'

contextBridge.exposeInMainWorld('lens',Object.fromEntries(
 channels.map(key=>[key,(arg?:unknown)=>{
   if(((key==='desktop'&&(arg as any)?.action!=='status')||key==='previewGrants'||key==='savedKey'||key==='monitoring'||key==='accountLogin')&&!navigator.userActivation.isActive)return Promise.resolve('failed')
   return ipcRenderer.invoke(key,arg)
 }])
))
