# ArgusLens

[English](README.md) · **简体中文**

ArgusLens 帮你查看 AI 编程工具的词元（Token）用量、预估费用和剩余订阅额度。它可以读取 OpenCode V2、Codex、Qwen Code、MiniMax Code 和 DeepSeek Harness 的本地使用记录。

[Windows 和 macOS](#快速开始) · [打开手机端](https://arguslens-mobile.pages.dev/) · [使用文档](#使用文档) · [参与贡献](CONTRIBUTING.md)

![ArgusLens 中文界面，按模型、服务商和日期展示近 30 天的示例词元用量](docs/usage-overview.zh-CN.png)

- [查看任务详情](docs/desktop.md#inspect-a-task)，了解每次调用使用了哪个模型、消耗了多少词元。
- [比较不同项目](docs/desktop.md#analyze-local-usage)的费用、缓存命中率和响应时间。
- [设置提醒](docs/desktop.md#manage-alerts)，及时了解余额不足、额度偏低或即将重置的情况。

## 快速开始

<a name="installer-builds"></a>

### Windows 和 macOS

**0.1.0 是预览版。** 请使用有权读取本仓库的 GitHub 账号登录。打开对应平台的构建页面，选择 `main` 分支中最近一次成功的构建，在 **Artifacts** 下下载 ZIP 文件并解压。下载有效期为 7 天。

| 平台 | 下载 | 安装 |
| --- | --- | --- |
| Windows x64 | [Windows 构建](https://github.com/PengyuW007/arguslens/actions/workflows/package-windows.yml) · `ArgusLens-windows` | 运行 EXE 安装程序。预览版未签名。 |
| 搭载 Apple 芯片的 Mac | [Mac 构建](https://github.com/PengyuW007/arguslens/actions/workflows/package-macos.yml)或[备用构建](https://github.com/PengyuW007/arguslens/actions/workflows/macos-fallback.yml) · `ArgusLens-macos-arm64` | 打开 DMG 文件，将 ArgusLens 拖入“应用程序”文件夹。应用采用临时签名，未经 Apple 公证。 |

启动后选择 **仅在本机使用**，打开 **任务调度**，选中一个会话即可查看调用详情。查看[本地记录](docs/desktop.md#local-history)无需登录，也无需 API 密钥。

<a name="connect-a-provider"></a>

### 查看账户额度

打开 **订阅与额度**，点击 **本机已发现** 下的客户端完成连接。在客户端登录后切回 ArgusLens，应用会自动复查待连接的本机账号。其他服务商可在 **账户管理 → AI 服务商连接** 中点击 **添加连接**。

- **Meta Muse App** — 点击 **连接并同步**，在独立窗口登录 [muse.ai](https://muse.ai/)。ArgusLens 会记住此网页登录状态，单独显示每周额度，与 Muse Code 分开。暂停监控或断开连接会清除此登录状态。详见[桌面额度](docs/providers.md#optional-desktop-quotas)。
- **Grok Build、Muse Code 等支持自动安装的工具** — 点击 **安装并连接** 或 **连接并检查**，按提示在官方页面授权，应用会自动复查。参阅[支持范围与限制](docs/providers.md#guided-client-setup)。即使 Meta 未返回订阅额度，Muse Code 仍可能列出模型。Copilot 可能只返回自动选择模式，不指定具体型号。
- **Codex** — 用 ChatGPT 账号登录本机的 Codex，再点击 **检查已登录的客户端**。
- **API 密钥** — 确认[所需权限](docs/providers.md#provider-keys-and-readings)，输入密钥后点击 **保存并同步**。请勿使用管理员密钥。

返回 **订阅与额度** 即可查看服务商提供的余额和重置时间。部分服务商只能验证连接是否成功。

<a name="use-your-phone"></a>

### 在手机上使用

用手机浏览器打开 [ArgusLens 手机端](https://arguslens-mobile.pages.dev/)，使用 GitHub、Google 或邮箱登录。

- **同步电脑数据** — 在电脑上打开 **ArgusLens** 菜单，查看将要共享的数据。如果[支持同步](docs/desktop.md#desktop-account-and-sync)，请选择 **登录并同步此电脑**。请在两端登录同一个 ArgusLens 账户，并保持桌面应用运行。
- **仅使用手机** — 打开 **ArgusLens → 账户与设备 → 管理 AI 账号**，通过[手机端代理服务](docs/mobile.md#connect-providers-on-mobile)逐一授权可用的服务商。查看 Codex 额度需要先从电脑同步。

## 隐私与控制

桌面端会在本机加密保存密钥。查询账户时不会发送提示词或项目文件。开启同步后，ArgusLens 会共享余额、额度和用量明细，包括每次调用的词元数。对话和桌面端密钥仍保留在本机。停止同步后，其他设备仍可查看最后一次上传的数据。

<a name="optional-opencode-routing"></a>

ArgusLens 默认处于 **仅监控** 模式。启用 [OpenCode 自动调度](docs/routing.md) 后，应用会先备份再修改 OpenCode 全局配置。只有在你明确同意后，调度器才会将免费模型作为备选。使用过程中仍可能产生费用。

<a name="usage-values"></a>

## 使用文档

以下专题文档和贡献指南目前提供英文版。

[桌面端指南](docs/desktop.md) · [连接服务商](docs/providers.md) · [手机端指南](docs/mobile.md) · [费用估算](docs/desktop.md#review-spending-trends) · [数值显示规则](docs/desktop.md#usage-values) · [设计说明](DESIGN.md)

## 反馈与贡献

欢迎[报告问题或提出功能建议](https://github.com/PengyuW007/arguslens/issues)。报告问题时，请附上操作系统信息，以及 **关于 ArgusLens → Source code** 中的提交编号。请勿附上密钥、提示词或账户信息。

<a name="development"></a>
<a name="commit-checks"></a>
<a name="commit-messages"></a>
<a name="mobile-pages-releases"></a>

[从源码运行](CONTRIBUTING.md#run-from-source) · [提交检查](CONTRIBUTING.md#commit-checks) · [提交信息规范](CONTRIBUTING.md#commit-messages) · [发布手机端](docs/deployment.md#mobile-pages-releases) · [发布检查清单](RELEASE.md) · [变更记录](Project_SSOT.md#change-history)

## 许可证与源码

Copyright 2026 PengyuW007. [ArgusLens](https://github.com/PengyuW007/arguslens) 采用 [MPL-2.0](LICENSE) 许可证。另请参阅[分发要求](CONTRIBUTING.md#license-and-source)、[版权声明](NOTICE)、[第三方声明](THIRD_PARTY_NOTICES.md)和[品牌使用指南](TRADEMARK.md)。
