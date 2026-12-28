// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {expandedQuota,quotaLevel,quotaView} from '../src/renderer/quota-view.ts'
import {join} from 'node:path'
import {readdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {displayValue,formatters,languageOf,messages,quotaStatus,routingNote,translate} from '../src/shared/i18n.ts'
import {cachedMeter,meter} from '../src/main/data.ts'

// Missing UI messages throw during rendering, including in quota fallback paths.
const renderer=join(import.meta.dirname,'../src/renderer')
const ui=readdirSync(renderer,{recursive:true})
  .filter(file=>/\.tsx?$/.test(file))
  .map(file=>readFileSync(join(renderer,file),'utf8')).join('\n')
for(const [,key] of ui.matchAll(/\bt\(['"]([^'"]+)['"]\)/g)){
  assert.ok(Object.hasOwn(messages,key),'Missing UI message: '+key)
}
for(const key of Object.keys(messages)){
  assert.ok(translate('zh',key).trim(),key)
  assert.ok(translate('en',key).trim(),key)
  assert.doesNotMatch(translate('en',key),/\p{Script=Han}/u,key)
}
assert.equal(languageOf(undefined),'zh')
assert.equal(languageOf('en'),'en')
assert.equal(languageOf('invalid'),'zh')
for(const key of ['allProviders','connected','canConnect','needsAttention','detectedOnly','providerDirectory',
 'checkFailed','pendingCheck','subscription','balance','history','configuration','plugin','discovery',
 'providerSearch','confirmKeyRemoval','unavailableSources','noDetectedProviders','noProviderMatches',
 'noAvailableMonitors','providerHint','detectedHint','oneModel','modelCount',
 'onlineCatalog','localDetection','updateCatalog','updatingCatalog','catalogTime','catalogCached',
 'catalogUnavailable','modelSearch','noModelMatches','contextWindow','maxOutput','inputPrice',
 'outputPrice','modelUnits','canReason','canUseTools','multimodal','supported','unsupported','showMoreModels',
 'showSavedKey','hideSavedKey','keyCopied','keyAccessFailed','keepSavedKey','enterKey','keyLimit','noKeyLimit','teamBalance','cash','voucher','spent','daily','allTime',
 'openRouterHelp','kimiChinaHelp','kimiGlobalHelp','gatewayHelp']){
  assert.match(translate('zh',key),/\p{Script=Han}/u,key)
  assert.deepEqual(translate('en',key).match(/\{\w+\}/g),translate('zh',key).match(/\{\w+\}/g),key)
}
// Keep account substitutions and the local-day coverage labels usable in both languages.
for(const key of ['browserWaiting','continueWith','quotaLeft','moreReadings','resetsAt','amountSpent','usageZone',
 'partialCoverage','coverageHelp','staleUsage','usageSubtotal','sourceScope','desktopTotals','desktopSharing']){
 assert.match(translate('zh',key),/\p{Script=Han}/u,key)
 assert.deepEqual(translate('zh',key).match(/\{\w+\}/g),translate('en',key).match(/\{\w+\}/g),key)
}
// Localized sentence order can differ. Both languages need the same replacements.
for(const key of ['taskAnalysis','trends','taskOverview','allSessions','callDetails','maximizeTable','restoreTable',
 'composition','everyProvider','today','yesterday','applyDates','customDates','dateLimit','modelUsage','modelCosts',
 'dailyUsage','dailyCost','hourlyCost','hourlyTokens','chartMode','chartBar','chartLine','chartBoth',
 'chartFuture','chartMissing','chartUnpriced','chartZero','dailyAverage','averageCost','peakCost','costChange','moreCalls','periods','startDate','endDate',
 'projectHelp','projects','detailExport','detailExportHelp','dailyExport','callTimestamp','callSessionId','callModel','callPriceSource',
 'todayOverview','todayPreview','historyUsage','usageOverview','providerShare','activityGrid',
 'activityHelp','rateChange','tokenDetails','usageNotPriced','analytics','analyticsRange','analyticsDays','analyticsCompare','analyticsExport','exportFormat',
 'averageTime','durationSeconds','pricedCoverage','projects','projectDirectory','unknownDirectory',
 'topProjects','allProjects','projectTimed','projectPriced','paceExhausted','paceRemaining',
 'usageDate','estimatedCost','averageSeconds','timedCalls','pricedCalls','planCalls','unpricedCalls','routingAgent']){
 const fields=lang=>translate(lang,key).match(/\{\w+\}/g)?.sort()
 assert.match(translate('zh',key),/\p{Script=Han}/u,key)
 assert.deepEqual(fields('zh'),fields('en'),key)
}
assert.equal(displayValue('en','go-save'),'Conserve Go quota')
for(const note of ['Go rate limit reached','Go quota unknown','Go quota exhausted','No eligible Go model',
 'Codex rate limit reached','Codex quota unknown','Codex quota exhausted','Codex subscription sign-in unverified',
 'Codex model or pricing unverified']){
 assert.match(routingNote('zh',note),/\p{Script=Han}/u)
 assert.equal(routingNote('en',note),note)
}
assert.equal(routingNote('zh','Go quota exhausted / Custom reason'),routingNote('zh','Go quota exhausted')+'\nCustom reason')
assert.equal(displayValue('zh','model-switched'),'切换模型')
assert.equal(displayValue('zh','custom-status'),'custom-status')
assert.equal(displayValue('en','constructor'),'constructor')
for(const state of ['succeeded','failed','interrupted','idle','running','unknown']){
 for(const lang of ['zh','en']){
  assert.notEqual(displayValue(lang,state),state)
  assert.ok(translate(lang,state+'Help').trim())
 }
}
for(const lang of ['zh','en']){
 const {time,number}=formatters(lang)
 assert.equal(time(1700000000),time(1700000000000))
 assert.equal(time(null),'—')
 assert.equal(time('unknown'),'—')
 assert.equal(number(12345),'12,345')
}
const old=cachedMeter('codex',{error:'检查 Codex CLI 登录'})
assert.equal(translate('en',old.error),'Check CLI sign-in')
const periods=cachedMeter('go',{rows:[{title:'5 小时'},{title:'每周'},{title:'每月'}]})
assert.deepEqual(periods.rows.map(x=>x.period),['hours','weekly','monthly'])
assert.equal(periods.rows[0].hours,5)
assert.equal(cachedMeter('codex',{rows:[{title:'1 hour'}]}).rows[0].hours,1)
assert.equal(cachedMeter('go',{error:'No API key set'}).error,'noKey')
const balance=meter('deepseek',{balance_infos:[{currency:'CNY',total_balance:'5',topped_up_balance:'3',granted_balance:'2'}]})
assert.deepEqual(cachedMeter('deepseek',{rows:[{title:'CNY',value:'5',state:'充值 3 · 赠送 2'}]}).rows,balance.rows)
assert.deepEqual(cachedMeter('deepseek',balance),balance)
// A successful Codex response can omit the limit state in both languages.
const [windowRow]=meter('codex',{rateLimits:{primary:{windowDurationMins:300,usedPercent:3}}}).rows
assert.equal(windowRow.hours,5)
assert.equal(windowRow.state,undefined)
assert.equal(quotaStatus('en',windowRow.state),'OK')
assert.equal(quotaStatus('zh',windowRow.state),displayValue('zh','ok'))
assert.equal(quotaStatus('en',null),'OK')
assert.equal(quotaStatus('en',''),'OK')
assert.equal(quotaStatus('zh',''),displayValue('zh','ok'))
assert.equal(quotaStatus('en','exhausted'),'Exhausted')
assert.equal(quotaStatus('en','rate_limit_reached'),'Rate limit reached')
assert.equal(quotaStatus('en','provider-status'),'provider-status')
console.log('Bilingual messages, locale formatting and cached quota tests passed')

assert.equal(quotaView(null),'list')
assert.equal(quotaView('invalid'),'list')
assert.equal(quotaView('cards'),'cards')
assert.equal(quotaView('list'),'list')
assert.equal(expandedQuota({},'Go',3),true)
assert.equal(expandedQuota({},'Go',4),false)
assert.equal(expandedQuota({Go:false},'Go',3),false)
assert.equal(expandedQuota({Go:true},'Go',10),true)
assert.equal(quotaLevel(0),'quotaEmpty')
assert.equal(quotaLevel(10),'quotaLow')
assert.equal(quotaLevel(11),null)
// Keep the summary aligned with the tightest window when the short window is healthy.
const mixedWindows=meter('codex',{rateLimits:{
  primary:{windowDurationMins:300,usedPercent:12},
  secondary:{windowDurationMins:10080,usedPercent:96}
}})
assert.equal(quotaLevel(mixedWindows.rows[0].value),null)
assert.equal(quotaLevel(mixedWindows.left),'quotaLow')
assert.equal(mixedWindows.rows.find(row=>row.value===mixedWindows.left).hours,168)

// Both locales must have their own sign-in controls and feedback.
for(const key of ['loginButton','loginWaiting','loginFailed','clientCheck','routerConsent','keyReason','clientConsent','geminiReason','copilotLogin','kimiLogin']){
  assert.match(translate('zh',key),/\p{Script=Han}/u,key)
}
