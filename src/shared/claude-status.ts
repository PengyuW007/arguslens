// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// An optional Claude Code status line. Project and session fields never enter the saved snapshot.
const relay=`const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const input=JSON.parse(fs.readFileSync(0,'utf8')),limits={},labels=[];
for(const key of ['five_hour','seven_day']){
 const row=input.rate_limits?.[key];
 if(Number.isFinite(row?.used_percentage)){
  limits[key]={used_percentage:row.used_percentage,resets_at:Number.isFinite(row.resets_at)?row.resets_at:null};
  const left=100-row.used_percentage;
  const text=left>0&&left<0.01?'<0.01':left>99.99&&left<100?'>99.99':left.toLocaleString('en-US',{maximumFractionDigits:2});
  labels.push((key==='five_hour'?'5h ':'7d ')+text+'% left')
 }
}
const file=path.join(process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),'arguslens-limits.json');
const tmp=file+'.'+process.pid;
fs.writeFileSync(tmp,JSON.stringify({at:Date.now(),limits:labels.length?limits:null}),{mode:384,flag:'wx'});
fs.renameSync(tmp,file);
console.log(labels.join(' / ')||'Claude Code')`
export const claudeSettings=JSON.stringify({statusLine:{type:'command',command:'node -e "'+relay.replace(/\n/g,' ')+'"'}},null,2)
