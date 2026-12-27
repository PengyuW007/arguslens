// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const labels = {
  en:{
    title:'AI accounts', add:'Connect AI account', intro:'Choose an AI account and authorize access to its quota or balance.',
    active:'Tap Refresh at the top to check all connected accounts.',
    automatic:'Returning to Quotas or reconnecting to the internet refreshes outdated readings.',
    limits:'Which AI accounts are supported?',
    scope:'Each AI account needs its own authorization.',
    requires:'Codex subscription checks are unavailable here.',
    personal:'Google AI Pro and Ultra personal limits are unavailable here. Gemini API project usage is separate.',
    source:'Mobile check', expires:'Access ends', check:'Check again', reconnect:'Reconnect', dismiss:'Dismiss',
    unavailable:'Couldn’t load available AI accounts. Try again.',
    desktopDetail:'Last readings uploaded by each computer. These may belong to different accounts.',
    select:'Choose a provider', back:'Back', close:'Close', next:'Connect read-only', working:'Checking…',
    refresh:'Refresh reading', remove:'Disconnect', again:'Try again',
    ago:'Last checked', safe:'For this tab only, up to one hour. Reloading or disconnecting clears local access. Revoke access at the provider to invalidate the credential.',
    trust:'Your key goes to the ArgusLens proxy on Supabase for verification and provider checks. Use a dedicated key. Never enter a model key or a full-access key.',
    key:'Read-only key', manage:'Provider settings', github:'Authorize on GitHub',
    code:'Enter this code on GitHub, then return here. Only approve the code shown in this tab.',
    go:'In OpenCode Console, create a custom key with only Usage → Read. Leave model requests and all other permissions off. This grant may expose workspace usage. Only your Go windows are displayed. Some plans may reject restricted keys.',
    xai:'Create a team management key with only ListPrepaidBalanceChanges. This permission includes balance history. Only the current balance is displayed.',
    copilot:'Approve the dedicated GitHub App with Plan read access only. The Supabase proxy exchanges the code and uses the token to read personal credits only. Organization usage is excluded.',
    windows:['5 hours','Week','Month'], left:'left', lastSeen:'last seen', resets:'Resets', refreshDue:'Refresh required',
    metrics:{go:'Remaining subscription quota',xai:'Team prepaid balance',copilot:'Personal AI credits used'},
    noUsage:'GitHub reported no personal Copilot usage data', stale:'Historical reading', offline:'Your phone is offline. Readings may be out of date.',
    errors:{
      providers_disabled:'No AI accounts are available to connect yet.',
      provider_unavailable:'Provider access stopped. Reconnect when available.',
      setup_incomplete:'AI account connections are not ready yet. Try again later.',
      400:'Check the key format and provider.',401:'Sign in again to connect.',403:'Access denied. Check the exact read permissions and account eligibility.',
      410:'The connection expired or the account changed. Reconnect to continue.',429:'Too many requests. Try again later.',502:'Could not verify the provider response. Try again later.',503:'This connection is currently unavailable. Try again later.'},
    failed:'Could not verify the reading. Try again later.', removed:'Disconnected from this tab.', desktop:'Desktop snapshots'
  },
  zh:{
    title:'AI 账号', add:'连接 AI 账号', intro:'选择你的 AI 账号，授权后即可查看额度或余额。',
    active:'点顶部刷新全部账号，也可单独刷新。',
    automatic:'返回订阅额度页或恢复网络时，会自动更新过期的读数。',
    limits:'支持哪些 AI 账号？',
    scope:'每个 AI 账号都需要单独授权。',
    requires:'当前暂不支持查询 Codex 订阅额度。',
    personal:'暂不支持读取 Google AI Pro 或 Ultra 个人订阅额度。Gemini API 项目用量与个人订阅分开计算。',
    source:'手机独立查询', expires:'连接到期', check:'重新检查', reconnect:'重新连接', dismiss:'关闭提示',
    unavailable:'无法加载可连接的 AI 账号，请重试。',
    desktopDetail:'以下为各电脑上次上传的读数，账号可能与手机授权的账号不同。',
    select:'选择服务商', back:'返回', close:'关闭', next:'只读连接', working:'正在验证…',
    refresh:'刷新读数', remove:'断开连接', again:'重试',
    ago:'上次查询', safe:'仅当前标签页有效，最长 1 小时。刷新页面或断开连接会清除本地访问权限。如需撤销凭证，请在服务商处操作。',
    trust:'密钥将发送至 ArgusLens 的 Supabase 代理，用于验证权限和查询服务商。请创建专用密钥，切勿输入模型调用密钥或全权限密钥。',
    key:'只读密钥', manage:'服务商设置', github:'前往 GitHub 授权',
    code:'在 GitHub 输入此代码后返回本页。只确认当前标签页显示的代码。',
    go:'在 OpenCode 控制台创建自定义密钥，只启用 Usage → Read。关闭模型调用及其他所有权限。该权限可能包含工作区用量，本页仅显示 Go 套餐额度。部分套餐可能不接受受限密钥。',
    xai:'创建团队管理密钥，仅允许 ListPrepaidBalanceChanges。该权限包含余额变动记录，本页只显示当前预付余额。',
    copilot:'授权专用 GitHub App 仅读取 Plan。Supabase 代理会用授权码换取令牌，仅读取个人 AI 积分用量，不含组织用量。',
    windows:['5 小时','每周','每月'], left:'剩余', lastSeen:'上次读数', resets:'重置时间', refreshDue:'请刷新读数',
    metrics:{go:'套餐剩余额度',xai:'团队预付余额',copilot:'个人 AI 积分用量'},
    noUsage:'GitHub 暂未提供个人 Copilot 用量数据', stale:'历史读数', offline:'手机已离线，当前读数可能已过期。',
    errors:{
      providers_disabled:'目前没有可连接的 AI 账号。',
      provider_unavailable:'服务商连接已停用，恢复后请重新连接。',
      setup_incomplete:'AI 账号连接功能尚未就绪，请稍后重试。',
      400:'请检查密钥格式和服务商。',401:'请重新登录后连接。',403:'未获访问权限，请核对只读权限及账号资格。',
      410:'连接已过期或账号已变更，请重新连接。',429:'请求过于频繁，请稍后重试。',502:'无法验证服务商返回的数据，请稍后重试。',503:'当前无法连接此服务商，请稍后再试。'},
    failed:'无法验证读数，请稍后重试。', removed:'已断开当前标签页的连接。', desktop:'桌面快照'
  }
}
