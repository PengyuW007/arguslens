import {contextBridge,ipcRenderer} from 'electron'
import {channels} from '../shared/ipc'

contextBridge.exposeInMainWorld('lens',Object.fromEntries(
 channels.map(key=>[key,(arg?:unknown)=>{
   if((key==='savedKey'||key==='accountLogin')&&!navigator.userActivation.isActive)return Promise.resolve('failed')
   return ipcRenderer.invoke(key,arg)
 }])
))
