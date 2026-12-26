// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const labels = {
  en:{
    title:'Provider checks', add:'Connect account', intro:'Check quotas or balances via Supabase, even with computers off.',
    active:'Tap Refresh at the top to check connected providers. No background monitoring.',
    source:'On demand via Supabase', check:'Check again', reconnect:'Reconnect', dismiss:'Dismiss',
    unavailable:'Couldn’t load providers. The Supabase proxy may be disabled or unavailable.',
    desktopDetail:'Task history and desktop sign-ins need a new upload from the computer.',
    select:'Choose a provider', back:'Back', close:'Close', next:'Connect read-only', working:'Checking…',
    refresh:'Refresh reading', remove:'Disconnect', again:'Try again',
    ago:'Last checked', safe:'For this tab only, up to one hour. Reloading or disconnecting clears local access. Revoke access at the provider to invalidate the credential.',
    trust:'Your key goes to the ArgusLens proxy on Supabase for verification and provider checks. Use a dedicated key. Never enter a model key or a full-access key.',
    key:'Read-only key', manage:'Provider settings', github:'Authorize on GitHub',
    code:'Enter this code on GitHub, then return here. Only approve the code shown in this tab.',
    go:'In OpenCode Console, create a custom key with only Usage → Read. Leave model requests and all other permissions off. This grant may expose workspace usage. Only your Go windows are displayed. Some plans may reject restricted keys.',
    xai:'Create a team management key with only ListPrepaidBalanceChanges. This permission includes balance history. Only the current balance is displayed.',
    copilot:'Approve the dedicated GitHub App with Plan read access only. The Supabase proxy exchanges the code and uses the token to read personal credits only. Organization usage is excluded.',
    windows:['5 hours','Week','Month'], left:'left', resets:'Resets', refreshDue:'Refresh required',
    metrics:{go:'Remaining subscription quota',xai:'Team prepaid balance',copilot:'Personal AI credits used'},
    noUsage:'GitHub reported no personal Copilot usage data', stale:'Last reading', offline:'Reconnect to continue.',
    errors:{
      providers_disabled:'No providers are enabled. Check again after the site operator enables one.',
      setup_incomplete:'The site operator needs to finish setting up the Supabase proxy. Check again after setup.',
      400:'Check the key format and provider.',401:'Sign in again to connect.',403:'Access denied. Check the exact read permissions and account eligibility.',
      410:'The connection expired. Connect again.',429:'Too many requests. Try again later.',502:'Could not verify the provider response. Try again later.',503:'The provider may be disabled or the proxy unavailable.'},
    failed:'Could not verify the reading. Try again later.', removed:'Disconnected from this tab.', desktop:'Desktop snapshots'
  },
  zh:{
    title:'服务商查询', add:'连接账号', intro:'通过 Supabase 代理查询额度或余额，电脑可关机。',
    active:'点顶部刷新可查询已连接的服务商，不会在后台自动监测。',
    source:'通过 Supabase 代理按需查询', check:'重新检查', reconnect:'重新连接', dismiss:'关闭提示',
    unavailable:'无法获取服务商列表，Supabase 代理可能未启用或暂时不可用。',
    desktopDetail:'任务记录和仅限桌面登录的读数，需要电脑再次上传才能更新。',
    select:'选择服务商', back:'返回', close:'关闭', next:'只读连接', working:'正在验证…',
    refresh:'刷新读数', remove:'断开连接', again:'重试',
    ago:'上次查询', safe:'仅当前标签页有效，最长 1 小时。刷新页面或断开连接会清除本地访问权限。如需撤销凭证，请在服务商处操作。',
    trust:'密钥将发送至 ArgusLens 的 Supabase 代理，用于验证权限和查询服务商。请创建专用密钥，切勿输入模型调用密钥或全权限密钥。',
    key:'只读密钥', manage:'服务商设置', github:'前往 GitHub 授权',
    code:'在 GitHub 输入此代码后返回本页。只确认当前标签页显示的代码。',
    go:'在 OpenCode 控制台创建自定义密钥，只启用 Usage → Read。关闭模型调用及其他所有权限。该权限可能包含工作区用量，本页仅显示 Go 套餐额度。部分套餐可能不接受受限密钥。',
    xai:'创建团队管理密钥，仅允许 ListPrepaidBalanceChanges。该权限包含余额变动记录，本页只显示当前预付余额。',
    copilot:'授权专用 GitHub App 仅读取 Plan。Supabase 代理会用授权码换取令牌，仅读取个人 AI 积分用量，不含组织用量。',
    windows:['5 小时','每周','每月'], left:'剩余', resets:'重置时间', refreshDue:'请刷新读数',
    metrics:{go:'套餐剩余额度',xai:'团队预付余额',copilot:'个人 AI 积分用量'},
    noUsage:'GitHub 暂未提供个人 Copilot 用量数据', stale:'历史读数', offline:'请联网后重试。',
    errors:{
      providers_disabled:'本站暂未启用任何服务商。请在管理员启用后重新检查。',
      setup_incomplete:'本站的 Supabase 代理配置尚未完成。请在管理员完成配置后重新检查。',
      400:'请检查密钥格式和服务商。',401:'请重新登录后连接。',403:'未获访问权限，请核对只读权限及账号资格。',
      410:'连接已过期，请重新连接。',429:'请求过于频繁，请稍后重试。',502:'无法验证服务商返回的数据，请稍后重试。',503:'此服务商可能未启用，或代理暂时不可用。'},
    failed:'无法验证读数，请稍后重试。', removed:'已断开当前标签页的连接。', desktop:'桌面快照'
  }
}
