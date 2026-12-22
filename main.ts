import {app,BrowserWindow,ipcMain,safeStorage,dialog} from 'electron'
import * as fs from 'node:fs'
import {join,dirname} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {parse,modify,applyEdits} from 'jsonc-parser'
import {snapshot,meter} from './data'
const home=homedir(),env=process.env,root=app.getPath('userData')
const path=(f:string)=>join(root,f)
const configDir=join(env.XDG_CONFIG_HOME||join(home,'.config'),'opencode')
const cfg=join(configDir,'opencode.jsonc')
const read=(f:string)=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
function atomic(f:string,s:string){
 fs.mkdirSync(dirname(f),{recursive:true})
 const tmp=f+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,s,{mode:0o600})
 fs.renameSync(tmp,f)
}
const put=(n:string,v:any)=>atomic(path(n),JSON.stringify(v))
function get(n:string){try{return JSON.parse(read(path(n)))}catch{return {}}}
const names=['go','codex','deepseek']
function codex(){
 const vendor=join(env.APPDATA||home,'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe')
 const exe=(process.platform==='win32'?[vendor]:['/opt/homebrew/bin/codex','/usr/local/bin/codex',join(home,'.local/bin/codex')]).find(p=>fs.existsSync(p))||'codex'
 return new Promise((resolve,reject)=>{
 const proc=spawn(exe,['app-server'],{windowsHide:true,stdio:['pipe','pipe','ignore'],cwd:home})
 const timer=setTimeout(()=>{proc.kill();reject()},12000)
 proc.on('error',reject);proc.stdin.on('error',reject)
 proc.on('close',()=>{clearTimeout(timer);reject()})
 const send=(o:any)=>proc.stdin.write(JSON.stringify(o)+'\n')
 createInterface({input:proc.stdout}).on('line',line=>{
 try{
 const v=JSON.parse(line)
 if(v.error){proc.kill();reject();return}
 if(v.id===1){send({method:'initialized'});send({id:2,method:'account/rateLimits/read'})}
 if(v.id===2){resolve(v.result);proc.kill()}
 }catch{}
 })
 send({id:1,method:'initialize',params:{clientInfo:{name:'arguslens',version:'0.1.0'}}})
 })
}
async function query(n:string){
 if(n==='codex')return codex()
 const key=safeStorage.decryptString(fs.readFileSync(path(n+'.key')))
 const url=n==='go'?'https://opencode.ai/inference/go/v1/usage':'https://api.deepseek.com/user/balance'
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+key}})
 if(!r.ok)throw Error()
 return r.json()
}
let pending:Promise<any>|undefined
function sync(){
 return pending??=Promise.all(names.map(async n=>{
 let info:any
 try{info=meter(n,await query(n))}catch{info={left:null,error:n==='codex'?'检查 Codex CLI 登录':fs.existsSync(path(n+'.key'))?'请检查网络或密钥':'未设置密钥'}}
 put(n+'.meter',{at:Date.now(),...info})
 })).finally(()=>pending=undefined)
}
function enable(free:boolean){
 if(dialog.showMessageBoxSync({type:'warning',message:'请关闭 OpenCode，并确认 Go 的 Use balance、Codex 自动充值均已关闭，且额度账户与 OpenCode 登录一致。将备份并更新全局配置。'+(free?'免费模型可能使用提交的数据进行训练。':''),buttons:['取消','确认并启用'],defaultId:0})!==1)return '已取消'
 if(fs.existsSync(path('installed.txt')))return '请先还原上次安装'
 const exists=fs.existsSync(cfg)
 if(!exists&&fs.existsSync(join(configDir,'opencode.json')))return '检测到另一配置文件，已停止'
 const old=exists?fs.readFileSync(cfg,'utf8'):'{}'
 let next=old.replace(/^\uFEFF/,'')
 const errors:any[]=[],c=parse(next,errors,{allowTrailingComma:true}),base=JSON.parse(read(join(__dirname,'template.json')))
 if(errors.length||!c||typeof c!=='object'||Array.isArray(c)||!Array.isArray(c.plugins??[])||c.plugins?.some((p:any)=>/quota-router|arguslens/i.test(p.package||p)))return '配置冲突，请先检查旧路由插件'
 const plugin=path('quota-router')
 const edit=(keys:string[],value:any)=>{next=applyEdits(next,modify(next,keys,value,{formattingOptions:{insertSpaces:true,tabSize:2}}))}
 for(const k of Object.keys(base.agents)){
 const a={...(c.agents?.[k]||base.agents[k])}
 if(k==='go-auto')a.system=(a.system||'').replace('Do not switch to other providers automatically. On quota or model failure tell the user and ask before using a different provider.','Respect the installed quota router. Never bypass stop decisions or use paid fallback.')
 edit(['agents',k],a)
 }
 edit(['default_agent'],'go-auto')
 edit(['plugins'],[...(c.plugins||[]),{package:plugin.replaceAll('\\','/')}])
 for(const f of ['index.js','policy.js'])atomic(join(plugin,f),read(join(__dirname,f)))
 put('quota-router/package.json',{name:'arguslens-router',version:'0.1.0',type:'module',exports:{'.':'./index.js'}})
 put('runtime.json',{exe:process.execPath,args:app.isPackaged?[]:[app.getAppPath()]})
 put('routing.json',{allowFree:free===true})
 put('original.json',{exists,old})
 if(exists?fs.readFileSync(cfg,'utf8')!==old:fs.existsSync(cfg))return '配置发生变化，已停止'
 atomic(cfg,next);atomic(path('installed.txt'),next)
 return '已启用，请重启 OpenCode 并选择 go-auto'
}
function restore(){
 if(!fs.existsSync(path('installed.txt'))||fs.readFileSync(cfg,'utf8')!==read(path('installed.txt')))return '配置已变更或尚未安装，保留现状'
 const b=get('original.json')
 if(typeof b.old!=='string')return '备份不可用'
 if(b.exists)atomic(cfg,b.old);else fs.unlinkSync(cfg)
 fs.unlinkSync(path('installed.txt'))
 return '已还原，请重启 OpenCode'
}
function dashboard(){
 let data:any={sessions:[],rows:[]},events=[]
 try{data=snapshot(join(env.XDG_DATA_HOME||join(home,'.local/share'),'opencode/opencode.db'))}catch{data.error='无法读取 OpenCode V2 数据库'}
 try{events=read(path('decisions.jsonl')).trim().split('\n').slice(-200).map(x=>JSON.parse(x))}catch{}
 return {...data,events,meters:names.map(n=>get(n+'.meter')),installed:fs.existsSync(path('installed.txt')),free:get('routing.json').allowFree}
}
app.whenReady().then(async()=>{
 if(process.argv.includes('--refresh-quotas')){try{await sync()}finally{app.quit()}return}
 if(!app.requestSingleInstanceLock()){app.quit();return}
 const w=new BrowserWindow({width:1250,height:820,minWidth:940,minHeight:650,backgroundColor:'#0e131b',autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}})
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 w.webContents.on('will-navigate',e=>e.preventDefault())
 app.on('second-instance',()=>{w.restore();w.show();w.focus()})
 const handlers={dashboard,sync:async()=>{await sync();return '查询完成，请查看各账户状态'},enable,restore,save:async (keys:any)=>{
 if(!safeStorage.isEncryptionAvailable())return '系统加密不可用'
 await pending
 for(const n of ['go','deepseek']){
 if(keys[n]?.trim())atomicKey(n,safeStorage.encryptString(keys[n].trim()))
 else if(keys['remove'+n])fs.rmSync(path(n+'.key'),{force:true})
 put(n+'.meter',{left:null,at:0})
 }
 await sync();return '已更新账户'
 }}
 for(const [k,f] of Object.entries(handlers))ipcMain.handle(k,async(e,a)=>{if(e.senderFrame!==w.webContents.mainFrame)return;try{return await f(a)}catch{return '操作失败，请检查配置及文件权限'}})
 await w.loadFile(join(__dirname,'index.html'))
 sync().catch(()=>{});setInterval(()=>sync().catch(()=>{}),60000)
})
function atomicKey(n:string,data:Buffer){fs.writeFileSync(path(n+'.key'),data,{mode:0o600})}
app.on('window-all-closed',()=>app.quit())