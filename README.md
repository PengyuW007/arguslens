# ArgusLens · 独眼巨人之眼

Electron + React + TypeScript · OpenCode V2 本地监控与可选调度，预览版 0.1.0。

Node 24 环境运行 npm install，npm start。npm test 离线验证选择、回退、SQLite 和额度解析。npm run packapp 在当前平台构建 dist 下的 NSIS 安装器或 DMG。预览构建未使用开发者证书签名。

## 使用

1. 先运行 OpenCode。应用每两秒只读最近 200 个会话，按轮次展示模型、变体、委派与各类 Token。路由计划按会话尾号和时间关联，仅供参考，实际记录以 assistant 消息为准。缺失的用量计数按 0 显示。记录成本并非账单。
2. 账户与设置内输入 Go、DeepSeek 密钥。密钥通过 Electron safeStorage 保存在用户目录。Codex 需要已登录的 CLI。每分钟联网查询额度，不上传项目内容。三者独立，ChatGPT 网页额度不在此列。
3. 确认 OpenCode 使用相同订阅，关闭 Go Use balance 和自动充值。退出 OpenCode，备份并启用，重启选择 go-auto。需要支持 session.hook 的 V2 版本。日志出现 loaded 后检查实际任务。旧版插件须先卸载。关键词、任务长度与代理决定四档难度。优先 Go，回退到通过验证的 Codex 订阅，免费模型需明确选择；未知或耗尽时无合格模型则停。直连 DeepSeek 永不自动消费。手动代理与项目配置可能绕过调度，不能保证零费用。
4. 关闭面板后插件可按需启动后台查询。卸载或移动应用前先关闭 OpenCode 并还原配置。全局配置有外部修改时拒绝覆盖。备份、路由日志及额度快照保存在用户应用数据目录，请勿分享。