export type Language = 'zh' | 'en'
export function languageOf(value:unknown):Language { return value==='en'?'en':'zh' }

// Keep both translations together, including messages returned as codes by the main process.
export const messages = {
  subtitle:['独眼巨人之眼','Eye of the Cyclops'],
  language:['界面语言','Interface language'],
  languageError:['无法保存语言设置，请检查文件权限','Could not save your language. Check file permissions.'],
  loading:['正在连接本地数据库…','Connecting to the local database…'],
  monitor:['任务监控','Task monitor'],
  log:['调度日志','Routing log'],
  settings:['账户与设置','Accounts & settings'],
  taskScheduling:['任务调度','Task scheduling'],
  quota:['订阅与额度','Subscription & quota'],
  routingRecords:['自动调度记录','Routing records'],
  allSessions:['全部会话','All sessions'],
  allCallsHelp:['含所有子会话','Includes subsessions'],
  recentCalls:['最近 200 个会话中的最新 200 次调用 · 点击会话标题查看详情','Latest 200 calls across the 200 most recent sessions · Select a title for details'],
  noRecentCalls:['最近的会话中暂无模型调用','No model calls in recent sessions'],
  tasks:['任务与子会话','Tasks and subsessions'],
  session:['会话','Session'],
  sessions:['会话','Sessions'],
  untitled:['未命名任务','Untitled task'],
  taskDetail:['任务详情','Task details'],
  turn:['轮次','Turn'],
  status:['状态','Status'],
  timeType:['时间 / 类型','Time / Type'],
  modelEvents:['模型与任务事件','Model and task events'],
  usage:['用量','Usage'],
  noTaskRecords:['当前轮次暂无任务记录','No task records in this turn'],
  accountSettings:['账户连接设置','Account connection settings'],
  routeSettings:['自动调度设置','Routing settings'],
  expandAll:['全部展开','Expand all'],
  collapseAll:['全部收起','Collapse all'],
  accountLabel:['账户','Account'],
  available:['剩余 / 余额','Remaining / Balance'],
  periodReset:['周期 / 重置时间','Period / Reset'],
  quotaLow:['额度偏低','Low quota'],
  quotaEmpty:['已用尽','Exhausted'],
  noBalance:['余额不足','No balance'],
  quotaNote:['Go 下的模型共享订阅额度。DeepSeek API 余额单独计算，仅用于监控。','Models on Go share one subscription. Direct DeepSeek API balances are monitored separately.'],
  codexCliHelp:['Codex 使用 CLI 登录状态','Codex uses your CLI sign-in'],
  active:['已启用','Enabled'],
  inactive:['未启用','Not enabled'],
  routeOrder:['Go → Codex 订阅 → 停止','Go → Codex subscription → Stop'],
  recordsHelp:['路由决策仅供参考，实际模型以任务记录为准','Routing decisions are approximate. Check task records for the actual model.'],
  time:['时间','Time'],
  quotaSnapshot:['额度快照','Quota snapshot'],
  decisionModel:['决策与模型','Decision and model'],
  decision:['决策','Decision'],
  noModel:['未指定模型','No model selected'],
  subscription:['订阅','Subscription'],
  monitorOnly:['仅监控','Monitor only'],
  checking:['查询中…','Checking…'],
  lastCheck:['最近查询','Last checked'],
  codexLogin:['检查 Codex CLI 登录','Check CLI sign-in'],
  checkKey:['请检查网络或密钥','Check connection or API key'],
  noKey:['未设置密钥','No API key set'],
  remaining:['剩余','remaining'],
  reset:['重置','Resets'],
  hour:['小时','hour'],
  hours:['小时','hours'],
  weekly:['每周','Weekly'],
  monthly:['每月','Monthly'],
  paid:['充值','Paid'],
  bonus:['赠送','Bonus'],
  routingOn:['已写入调度配置','Routing configured'],
  refreshRate:['本地每 2 秒更新 · 额度每分钟同步','Sessions refresh every 2 seconds · Quotas sync every minute'],
  dbError:['无法读取 OpenCode V2 数据库','Cannot read the OpenCode V2 database'],
  busy:['处理中…','Working…'],
  sync:['立即同步','Sync now'],
  synced:['查询完成，请查看各账户状态','Sync complete. Check each account for details.'],
  search:['搜索会话或目录','Search sessions or folders'],
  waiting:['等待 OpenCode 会话','Waiting for an OpenCode session'],
  parent:['返回父会话','Back to parent session'],
  childTask:['查看子任务','View subtask'],
  allTurns:['全部轮次','All turns'],
  call:['次调用','call'],
  calls:['次调用','calls'],
  modelCalls:['模型调用次数','Model calls'],
  input:['输入 Token','Input tokens'],
  output:['输出 Token','Output tokens'],
  reasoning:['推理 Token','Reasoning tokens'],
  cacheRead:['缓存读取 Token','Cache read tokens'],
  cacheWrite:['缓存写入 Token','Cache write tokens'],
  callsHelp:['所选轮次的实际调用','Calls in selected turns'],
  inputHelp:['模型读取的提问和上下文','Prompts and context'],
  outputHelp:['模型生成的回复和指令','Replies and tool calls'],
  reasoningHelp:['模型内部推理消耗','Internal reasoning'],
  cacheReadHelp:['从缓存复用的上下文','Reused context'],
  cacheWriteHelp:['新存入缓存的上下文','Newly cached context'],
  distribution:['模型调用分布','Model call breakdown'],
  providerModel:['提供商 / 模型','Provider / Model'],
  variant:['推理档位','Tier'],
  callCount:['次数','Calls'],
  noCalls:['所选范围内暂无模型调用','No model calls in this selection'],
  noMatches:['没有匹配的会话','No matching sessions'],
  sessionUnavailable:['该会话不在最近 200 个会话中','Session outside the latest 200 sessions'],
  planned:['计划','Planned'],
  actual:['实际','Actual'],
  variantMissing:['等级未记录','Variant not recorded'],
  cost:['记录成本','Recorded cost'],
  recent:['最近 200 条路由事件','Last 200 routing events'],
  noEvents:['暂无记录。启用后重启 OpenCode，选择 go-auto。','No events yet. After enabling routing, restart OpenCode and select go-auto.'],
  accounts:['账户连接','Connected accounts'],
  keyHelp:['密钥由系统加密保存。留空保留现有密钥。Codex 使用 CLI 登录。','The system encrypts saved keys. Leave a field blank to keep its current key. Codex uses your CLI sign-in.'],
  storedLocally:['已保存到本机','Saved locally'],
  apiKey:['API 密钥','API key'],
  remove:['删除','Remove'],
  key:['密钥','key'],
  save:['保存并同步','Save and sync'],
  saved:['已更新账户','Accounts updated'],
  encryptionError:['系统加密不可用','System encryption is unavailable'],
  routing:['全局自动调度','Global routing'],
  routingHelp:['Go → Codex 订阅 → 停止。DeepSeek 直连不参与付费回退。启用前请确认账户一致并关闭额外扣费。','Go → Codex subscription → Stop. Routing never falls back to paid DeepSeek API calls. Check that the accounts match and disable extra charges before enabling routing.'],
  free:['允许免费 Big Pickle 兜底（提交的数据可能用于训练）','Allow free Big Pickle fallback (submitted data may be used for training)'],
  enable:['备份并启用','Back up and enable'],
  restore:['还原配置','Restore configuration'],
  warning:['请关闭 OpenCode，并确认 Go 的 Use balance、Codex 自动充值均已关闭，且额度账户与 OpenCode 登录一致。将备份并更新全局配置。','Close OpenCode. Make sure Use balance in Go and auto-recharge in Codex are off and the quota accounts match your OpenCode sign-ins. ArgusLens will back up and update your global configuration.'],
  freeWarning:['免费模型可能使用提交的数据进行训练。','The free model may use submitted data for training.'],
  cancel:['取消','Cancel'],
  confirm:['确认并启用','Confirm and enable'],
  cancelled:['已取消','Cancelled'],
  restoreFirst:['请先还原上次安装','Restore the previous configuration first.'],
  otherConfig:['检测到另一配置文件，已停止','Another configuration file was found. No changes were made.'],
  conflict:['配置冲突，请先检查旧路由插件','Configuration conflict. Check for an older routing plugin.'],
  changed:['配置发生变化，已停止','The configuration changed. Update stopped.'],
  enabled:['已启用，请重启 OpenCode 并选择 go-auto','Routing enabled. Restart OpenCode and select go-auto.'],
  noRestore:['配置已变更或尚未安装，保留现状','Configuration changed or routing is not installed. No changes were made.'],
  noBackup:['备份不可用','Backup unavailable'],
  restored:['已还原，请重启 OpenCode','Configuration restored. Restart OpenCode.'],
  failed:['操作失败，请检查配置及文件权限','Operation failed. Check your configuration and file permissions.'],
  file:['文件','File'], quit:['退出','Quit'], edit:['编辑','Edit'], undo:['撤销','Undo'], redo:['重做','Redo'],
  cut:['剪切','Cut'], copy:['复制','Copy'], paste:['粘贴','Paste'], selectAll:['全选','Select all'],
  view:['视图','View'], reload:['重新加载','Reload'], forceReload:['强制重新加载','Force reload'],
  toggleDevTools:['切换开发者工具','Toggle developer tools'], resetZoom:['实际大小','Actual size'],
  zoomIn:['放大','Zoom in'], zoomOut:['缩小','Zoom out'], togglefullscreen:['切换全屏','Toggle full screen'],
  window:['窗口','Window'], minimize:['最小化','Minimize'], close:['关闭','Close']
} as const satisfies Record<string,readonly [string,string]>

export type Message = keyof typeof messages
export function translate(lang:Language,key:Message):string {
  return messages[key][lang==='zh'?0:1]
}

// Only localize known application values. Keep identifiers and unknown provider values intact.
const values:Record<string,[string,string]>={
  user:['用户','User'], assistant:['助手','Assistant'], delegate:['委派','Delegation'],
  system:['系统','System'], 'new-task':['新任务','New task'],
  'model-switched':['切换模型','Model switched'], 'agent-switched':['切换代理','Agent switched'],
  route:['调度','Routing'], prompt:['提示词','Prompt'], child:['子任务','Subtask'],
  continue:['继续','Continue'], retry:['重试','Retry'], guard:['请求检查','Request check'],
  loaded:['插件已加载','Plugin loaded'], 'refresh-error':['额度刷新失败','Quota refresh failed'],
  go:['Go 订阅','Go subscription'], 'go-save':['节省 Go 额度','Conserve Go quota'],
  codex:['Codex 订阅','Codex subscription'], 'codex-save':['节省 Codex 额度','Conserve Codex quota'],
  free:['免费回退','Free fallback'], stop:['停止','Stop'],
  low:['低','Low'], medium:['中','Medium'], high:['高','High'], xhigh:['极高','Extra high'],
  idle:['空闲','Idle'], running:['运行中','Running'], pending:['等待中','Pending'],
  success:['成功','Success'], completed:['已完成','Completed'], error:['错误','Error'], failed:['失败','Failed'],
  cancelled:['已取消','Cancelled'], canceled:['已取消','Cancelled'], aborted:['已中止','Aborted'],
  interrupted:['已中断','Interrupted'], stopped:['已停止','Stopped'], done:['已完成','Done'],
  'tool-calls':['工具调用','Tool calls'], length:['达到长度限制','Length limit'],
  'content-filter':['内容过滤','Content filter'], unknown:['未知','Unknown'], other:['其他','Other'],
  busy:['忙碌','Busy'], finished:['已完成','Finished'], failure:['失败','Failure'], timeout:['超时','Timeout'],
  'tool-call':['工具调用','Tool call'], 'tool_calls':['工具调用','Tool calls'], 'end_turn':['轮次结束','End of turn'],
  'rate-limit':['请求限流','Rate limited'], rate_limited:['请求限流','Rate limited'], limit_reached:['达到上限','Limit reached'],
  disabled:['已禁用','Disabled'], unavailable:['不可用','Unavailable'], blocked:['已阻止','Blocked'],
  ok:['正常','OK'], exhausted:['已用尽','Exhausted'], limited:['已受限','Limited'],
  exceeded:['已超限','Limit exceeded'], rate_limit_reached:['达到速率限制','Rate limit reached'],
  usage_limit_reached:['用量已达上限','Usage limit reached'], credits_exhausted:['余额已用尽','Credits exhausted']
}
export function displayValue(lang:Language,value?:string) {
  if(!value)return ''
  return Object.hasOwn(values,value)?values[value][lang==='zh'?0:1]:value
}

export function quotaStatus(lang:Language,state?:string|null){
  return displayValue(lang,state||'ok')
}

export function formatters(lang:Language){
  const locale=lang==='zh'?'zh-CN':'en-US'
  const date=new Intl.DateTimeFormat(locale,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
  const number=new Intl.NumberFormat(locale,{maximumFractionDigits:20})
  return {
    time:(x:number|string)=>{
      if(!x)return '—'
      const timestamp=new Date(typeof x==='number'&&x<1e11?x*1000:x)
      return Number.isFinite(timestamp.getTime())?date.format(timestamp):'—'
    },
    number:(x:number)=>number.format(x)
  }
}
