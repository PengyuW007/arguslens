import {contextBridge,ipcRenderer} from 'electron'
import {channels} from '../shared/ipc'

contextBridge.exposeInMainWorld('lens',Object.fromEntries(
 channels.map(key=>[key,(arg?:unknown)=>ipcRenderer.invoke(key,arg)])
))
