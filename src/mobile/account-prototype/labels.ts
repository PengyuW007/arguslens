// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const labels = {
  en: {
    title:'Provider connections', language:'Language', demo:'Simulation only',
    choose:'Connect an account', intro:'Select a provider to connect your account.',
    options:'Choose a connection', choices:'options', backOptions:'Back to options', switchMethod:'Disconnect the current demo to switch methods.',
    providers:'Providers',
    search:'Search providers or plans', clear:'Clear search', empty:'No matching providers. Try a different name.',
    results:'Available', active:'Connected', directory:'View only', connect:'Connect',
    unsupported:'These providers do not support connections.',
    pages:'Provider groups', swipe:'Swipe to browse',
    safe:'No sign-in, credentials or charges. Reload to reset.',
    review:'Review permissions', reading:'What you could see', risk:'Access and spending',
    remove:'Ending real access', back:'Back to providers',
    succeed:'Simulate success', fail:'Simulate failure', retry:'Try again',
    connected:'Simulated connection', failed:'Connection failed', disconnect:'Disconnect demo',
    removed:'Demo disconnected', sample:'Sample reading', local:'Local demo tokens', stamp:'Simulated at',
    disclaimer:'Disconnecting clears this sample only. It does not revoke real access.',
    key:'API key', plan:'Plan key', client:'Local client', cli:'CLI sign-in', desktop:'Desktop app',
    browser:'Browser session', oauth:'OAuth with PKCE',
    balance:'Available balance', teamBalance:'Team balance', subscription:'Remaining quota',
    keyLimit:'Remaining key budget', connectionOnly:'Visible models',
    modelNames:'Sample A, Sample B', modelInfo:'Visible model names only. A model list cannot confirm credit or paid access.',
    keyRisk:'A real key may allow paid calls. The demo never asks for one.',
    keyRemove:'Revoke the key in the provider’s settings.',
    keyFailure:'The sample key was rejected. No connection was created.',
    clientRisk:'The desktop uses a signed-in session. Its permissions may extend beyond reading usage.',
    clientRemove:'End the session in the original client or provider account.',
    clientFailure:'The simulated desktop session was unavailable. No connection was created.',
    deepseek:{
      reading:'Available balance by currency, including top-ups and grants.',
      risk:'A normal key can pay for model calls. No balance-only grant is documented.',
      remove:'Remove the key in the DeepSeek Platform console.'
    },
    openrouter:{
      reading:'The key’s remaining budget. Account credits may be hidden.',
      risk:'OAuth keys can spend credits even with a cap. Read-only billing uses a separate management key that ArgusLens does not accept.',
      remove:'Revoke the issued key in OpenRouter’s key settings.',
      failure:'The simulated approval was declined. No key was issued.'
    }
  },
  zh: {
    title:'服务商连接', language:'语言', demo:'仅限模拟',
    choose:'连接账号', intro:'选择服务商，再选择套餐或连接方式。',
    options:'选择套餐或连接方式', choices:'种方式', backOptions:'返回连接方式', switchMethod:'请先解除当前模拟连接，再切换方式。',
    providers:'服务商',
    search:'搜索服务商或套餐', clear:'清空搜索', empty:'未找到匹配的服务商，请尝试其他名称。',
    results:'支持连接', active:'已连接', directory:'仅查看', connect:'连接',
    unsupported:'这组服务商仅供查看，暂不支持连接账号。',
    pages:'服务商分组', swipe:'左右滑动切换分组',
    safe:'无需登录或提供凭证，不会扣费。刷新即可重置。',
    review:'查看授权范围', reading:'可查看的数据', risk:'权限与消费风险',
    remove:'如何撤销真实授权', back:'返回服务商列表',
    succeed:'模拟成功', fail:'模拟失败', retry:'重试',
    connected:'模拟连接成功', failed:'连接失败', disconnect:'解除模拟连接',
    removed:'已解除模拟连接', sample:'示例读数', local:'本地模拟词元数', stamp:'模拟时间',
    disclaimer:'解除连接只会清除此示例，不会撤销真实授权。',
    key:'API 密钥', plan:'套餐密钥', client:'本地客户端', cli:'命令行登录', desktop:'桌面应用',
    browser:'浏览器会话', oauth:'OAuth 授权（PKCE）',
    balance:'可用余额', teamBalance:'团队余额', subscription:'剩余额度',
    keyLimit:'密钥剩余预算', connectionOnly:'可见模型',
    modelNames:'示例模型 A、示例模型 B', modelInfo:'仅显示可见的模型名称，无法据此确认余额或付费调用权限。',
    keyRisk:'真实密钥可能允许付费调用。此模拟不会要求提供密钥。',
    keyRemove:'在服务商的账号设置中撤销密钥。',
    keyFailure:'示例密钥未通过验证，未建立连接。',
    clientRisk:'桌面端使用已登录的会话，其权限可能超出查询用量的范围。',
    clientRemove:'在原客户端或服务商账号中结束会话。',
    clientFailure:'模拟的桌面会话不可用，未建立连接。',
    deepseek:{
      reading:'按币种显示可用余额，包括充值余额和赠金。',
      risk:'普通密钥可以调用付费模型。官方文档未列出仅查询余额的权限。',
      remove:'在 DeepSeek 开放平台控制台删除密钥。'
    },
    openrouter:{
      reading:'密钥的剩余预算。账号余额可能不可见。',
      risk:'OAuth 密钥即使设了限额也能消费。只读账单需要单独的管理密钥，ArgusLens 不接受此类密钥。',
      remove:'在 OpenRouter 的密钥设置中撤销已签发的密钥。',
      failure:'模拟授权被拒绝，未签发密钥。'
    }
  }
}
