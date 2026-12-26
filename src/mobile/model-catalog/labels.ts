// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

const en = {
  title:'Model catalog', updated:'Updated', loading:'Loading catalog…',
  error:'Could not load the catalog. Check your connection and try again.',
  search:'Model, provider or both', within:'Search models', only:'Only', clearSearch:'Clear search',
  remove:'Remove provider', model:'model', models:'models', more:'Show more models',
  empty:'No matching models', again:'Try a shorter name or model ID.', clear:'Search all providers',
  context:'Context', limit:'Max output', prices:'USD per 1M tokens',
  input:'Input', output:'Output', read:'Cache read', write:'Cache write',
  all:'All {count} providers', collapse:'Show fewer', low:'Lowest first', high:'Highest first', original:'Restore original order',
  sort:'Sort by price', details:'Catalog details',
  pin:'Pin provider', unpin:'Unpin provider', pinned:'Pinned',
  loadingPins:'Loading pins…', savingPins:'Saving pins…', accountPins:'Saved to your account',
  loadError:'Could not load your account pins.', saveError:'Could not confirm this change. Retry to sync.',
  limitError:'Your pin list is full. Unpin a provider first.',
  legacy:'These browser pins may belong to another account.', importPins:'Add to my account',
  pins:'Pins sync across devices signed in to your account. The newest pins with both prices appear first. Price sorting overrides pins.',
  provider:'Provider', showIds:'Show IDs', hideIds:'Hide IDs',
  note:'Base rates only. A dash means no data. Zero rates may require a subscription.',
  ranking:'Remaining places favor complete prices from the model publisher and OpenRouter, then other selected providers. This order does not measure usage.',
  grouping:'Listings are grouped by model ID and name. Context and maximum output are token limits for each provider.'
}
const zh:typeof en = {
  title:'模型目录', updated:'更新于', loading:'正在加载模型目录…',
  error:'无法加载模型目录，请检查网络连接后重试。',
  search:'模型和服务商可一起搜', within:'搜索模型', only:'只看', clearSearch:'清空搜索',
  remove:'移除服务商', model:'个模型', models:'个模型', more:'显示更多模型',
  empty:'没有匹配的模型', again:'试试更短的名称或模型 ID。', clear:'在全部服务商中搜索',
  context:'上下文', limit:'最大输出', prices:'美元 / 百万词元',
  input:'输入', output:'输出', read:'缓存读取', write:'缓存写入',
  all:'全部 {count} 家', collapse:'收起', low:'从低到高', high:'从高到低', original:'恢复默认顺序',
  sort:'价格排序', details:'目录说明',
  pin:'置顶服务商', unpin:'取消置顶', pinned:'已置顶',
  loadingPins:'读取置顶中…', savingPins:'保存置顶中…', accountPins:'已保存到当前账号',
  loadError:'无法读取账号置顶。', saveError:'未能确认置顶更改，请重试。',
  limitError:'置顶列表已满，请先取消部分置顶。',
  legacy:'以下浏览器置顶可能来自其他账号。', importPins:'合并到当前账号',
  pins:'同一账号在不同设备上共享置顶。输入和输出价格齐全时，最近置顶的优先。手动按价格排序时，暂时忽略置顶顺序。',
  provider:'服务商', showIds:'显示 ID', hideIds:'隐藏 ID',
  note:'仅显示基础价格。横线表示未提供数据，零报价也可能需要订阅。',
  ranking:'其余位置优先展示原厂和 OpenRouter 的完整报价，再由其他常见服务商补位。此顺序不代表实际使用量。',
  grouping:'模型按 ID 和名称分组。上下文和最大输出按词元计，各服务商的限制可能不同。'
}
export const labels = {en, zh}
