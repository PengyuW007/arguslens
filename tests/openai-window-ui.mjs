// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {app,BrowserWindow,dialog,session} from 'electron'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const directory=mkdtempSync(join(app.getPath('temp'),'arguslens-preview-'))
app.setPath('userData',directory)
const target='https://platform.openai.com/settings/organization/billing/credit-grants'
const table=`<table>
<tr><th>Received</th><th>State</th><th>Balance</th><th>Expires</th></tr>
<tr hidden><td>not visible</td></tr>
<tr><td>Nov 03, 2020</td><td>Available</td><td>$8.10 / $25.00</td><td>Dec 02, 2099</td></tr>
</table>`
app.whenReady().then(async()=>{
  const file=join(directory,'preview.cjs')
  await build({entryPoints:['src/main/openai-window.ts'],platform:'node',external:['electron'],bundle:true,outfile:file})
  const {platformPreview,allowedNavigation}=createRequire(import.meta.url)(file)
  for(const url of ['file:///tmp/test','https://platform.openai.com.example.org','https://example@auth.openai.com',
    'https://auth.openai.com:8080','http://platform.openai.com','blob:https://platform.openai.com/123','invalid']){
    assert.equal(allowedNavigation(url),false)
  }
  const parent=new BrowserWindow({show:false})
  const preview=platformPreview()
  let html,confirms=0
  const partitions=new Set()
  // Replace HTTPS before the preview window navigates. No account requests leave this test.
  app.on('session-created',ses=>{
    assert.notEqual(ses,session.defaultSession)
    assert.equal(ses.isPersistent(),false)
    assert.ok(!partitions.has(ses))
    partitions.add(ses)
    ses.protocol.handle('https',request=>{
      assert.equal(request.url,target)
      return new Response(html,{headers:{'Content-Type':'text/html'}})
    })
  })
  dialog.showMessageBox=async()=>{confirms++;return {response:1}}
  for(const [width,height] of [[940,650],[1250,820]]){
    parent.setContentSize(width,height)
    html='<input value="synthetic">'+table+'<script>window.open("https://example.org")</script>'
    const result=await preview(parent)
    assert.deepEqual(result.grants,[{received:'2020-11-03',expires:'2099-12-02',remaining:810,granted:2500,kind:'Unclassified'}])
    assert.equal(BrowserWindow.getAllWindows().length,1)
  }
  const recovery=[]
  dialog.showMessageBox=async(_,options)=>{
    if(options.buttons.length===2){confirms++;return {response:1}}
    recovery.push(options.message)
    return {response:2}
  }
  html=table.replace('$8.10','missing')
  assert.equal(await preview(parent),'cancelled')
  assert.match(recovery.pop(),/could not be verified/)
  html='<script>history.replaceState({}, "", "/login")</script>'+table
  const pending=preview(parent)
  const child=parent.getChildWindows()[0]
  await delay(1500)
  assert.equal(confirms,3)
  assert.equal(await child.webContents.executeJavaScript('typeof window.lens'), 'undefined')
  assert.equal(await child.webContents.executeJavaScript('typeof require'), 'undefined')
  assert.equal(await preview(parent),'cancelled')
  child.destroy()
  assert.equal(await pending,'cancelled')
  html='<script>location.href="https://example.org"</script>'
  assert.equal(await preview(parent),'cancelled')
  assert.match(recovery.pop(),/blocked/)
  assert.equal(partitions.size,5)
  console.log('Private grant preview, isolation, cancellation, navigation and unsupported rows passed.')
}).then(()=>app.quit(),error=>{console.error(error);app.exit(1)})
app.on('quit',()=>rmSync(directory,{recursive:true,force:true,maxRetries:3}))
setTimeout(()=>{console.error('Preview test timed out');app.exit(1)},25000).unref()
