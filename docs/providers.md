<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# Desktop provider connections

[ArgusLens](../README.md) · [Codex](#check-codex) · [Local clients](#local-client-accounts) · [Desktop quotas](#optional-desktop-quotas) · [Keys and readings](#provider-keys-and-readings) · [Mobile checks](mobile.md#connect-providers-on-mobile)

## Check account usage

In **Subscription & quota**, open **Manage accounts** and select **AI provider connections**. Search for providers and models by name or ID. Select **Add connection** to see available monitors. Open an account to see its sign-in options. Check the status at the top of the account for the latest result. Separate action messages appear beside the buttons. For a manual connection, enter its key and select **Save and sync**. All models under that account share one key. Codex uses the CLI sign-in. ArgusLens encrypts keys with Electron `safeStorage` in its local user data directory. **Saved locally** means a key file exists. **Connected** means the latest monitor query succeeded. Check **Needs attention** for pending or failed checks.

Open a saved account and select the eye icon to show its full API key. Select it again to hide the key. The key also hides after 30 seconds, when the window loses focus or when you leave the account. **Copy** works while the key is hidden. The confirmation appears beside the saved key label in the selected language. It always copies the saved key, even if you have typed a replacement under **Edit API key**. Select **Save and sync** to apply the replacement.

ArgusLens tries to clear the copied key after 30 seconds or on normal exit, whichever comes first. It leaves changed clipboard contents alone. Clipboard history and other apps may retain copies. Keys saved by earlier versions work without migration on the same device and user account, provided the system can still decrypt them. ArgusLens cannot retrieve keys you never saved here.

Opening the dialog or choosing **Rescan** combines global OpenCode provider declarations, recorded calls and the latest model list saved by the optional routing plugin. **Local** shows every provider found on this device. **Detected only** narrows that list to providers without an account monitor. Look under **Needs attention** for supported local clients waiting for readings. If all monitors are hidden, use **Ignored / paused** to restore the ones you want. **All** includes supported monitors and built-in directory suggestions. Only supported API monitors accept keys. Discovery works without routing and never changes OpenCode settings.

You can also open **Settings → AI provider connections**. On desktop, change the interface language only under **ArgusLens → Language** at the top left. Switching languages keeps your search, filter, open provider and unsaved input.

## Guided client setup

Open **AI provider connections** and select a provider. Choose **Install and connect** if the official command-line tool is missing. **Connect and check** uses the existing installation. Both actions check the current sign-in before requesting browser authorization. Choosing either action enables the selected monitor. Complete the provider’s authorization yourself. If a device code appears, compare it with the code on the official site. Never share it.

ArgusLens checks the account again after authorization. Keep the account detail open to see any supported model listing. A sign-in alone does not guarantee a quota or model list. Choose **Cancel** to stop setup. An already installed tool or a login completed in the browser can remain after cancellation.

| Client | Guided installation and authorization |
| --- | --- |
| Codex, Claude Code, GitHub Copilot | macOS and Windows on x64 and ARM64. Claude limits additionally require the [status line](#local-client-accounts). |
| Grok Build, Muse Code, Antigravity, Volcengine Ark | macOS and Windows on x64 and ARM64. Use the programming subscription account. Antigravity Model Credits stays a separate opt-in. |
| Kimi Code | macOS and Windows on x64 and ARM64. Select the account region first. The selection applies to future checks in ArgusLens. An explicit Kimi environment setting takes precedence. |
| Kiro | Guided installation on Mac. Use a personal AWS Builder ID for guided sign-in. Windows needs an existing Kiro CLI. Use your organization's configured client for enterprise access. |
| AIHubMix | **Install official CLI** on Mac or Windows x64. Complete the Manage Key setup in the official tool before connecting. |
| Tencent Cloud | Bring a configured Tencent CLI with the named profile. ArgusLens cannot create cloud credentials. |
| Website and key connections | Use the existing website sign-in or provider key form. There is no CLI installation step. |

Downloads can be several hundred megabytes. ArgusLens verifies the pinned release digest and installs a native executable under `~/.arguslens/clients` without changing PATH or overwriting an existing file. It does not run a shell installer. To remove an app-managed tool, pause that monitor, close ArgusLens and remove only that executable. A newer official installation in a normal search location takes precedence. If a download has been retired, update ArgusLens or use the provider's installation guide.

## Diagnose a missing reading

In **Subscription & quota**, **Found on this device** shows local clients awaiting setup or a reading. Check the status beside each client. A client already shown in the quota list or cards does not repeat here. **App** means a matching desktop application name, **CLI** means an executable command-line tool and **App + CLI** means both were found. Hover over the label for details. These labels do not confirm a login or subscription.

Each group counts as one client when you expand the list. The Antigravity CLI (`agy`) supports model quotas and model credits. The Tencent CLI (`tccli`) supports TokenHub Personal and Hunyuan. Select a monitor within the group to open its own connection settings. Connecting or hiding one leaves the other available.

Search by the desktop name, such as ChatGPT or Grok Bot. Optional monitors require **Connect and sync** once. Return to ArgusLens after signing in externally. The app rescans known paths and retries pending local account checks. Paused and ignored monitors stay hidden. Web sessions, API keys and Antigravity Model Credits keep their own connection steps.

A desktop app, a command-line tool (CLI), a signed-in account and a readable allowance are separate checks. A matching Mac or Windows application name is only a hint. A CLI found on disk may still be incompatible or signed out. **Rescan** checks installation paths without launching tools. Use the account action to retry a failed query. Connected optional clients show their current windows or balance above **Connection instructions**.

After a recent account response, opening Codex, GitHub Copilot, Grok Build or Muse Code can show recognized models from the selected client first. Look for **Listed by client**. This list can vary by version, policy and client configuration. Muse can return a catalog without a subscription allowance. The catalog does not confirm inference access. If Copilot only returns `auto`, the panel indicates automatic selection separately from named models. Connection details show available subscription windows for Codex, Copilot, Claude Code and Kimi Code, including unlimited Copilot entitlements. A missing or empty list does not invalidate a quota reading.

Select **Meta Muse Code** to see the latest check. **Client responded** means the CLI answered without a usable quota. The response alone cannot establish whether you have a subscription or how much remains.

- **No subscription reading** (`no_allowance`) means Muse returned an empty allowance. Check **Subscriptions → Muse Code** in Meta Accounts Center for the account used by the CLI. Muse chat and separately billed API usage do not provide this reading.
- **API key** (`api_key`) means the CLI reported key-based access. ArgusLens removes inherited API keys for the check. A key stored by the CLI can still take [priority over browser sign-in](https://dev.meta.ai/docs/muse-code/auth). Check the CLI billing mode.
- **No readings available** means the CLI reported no usage data. Retry later. An expired reading, an unexpected response and a sign-in failure have separate messages.

On a compatible CLI, [Meta recommends `muse usage`](https://dev.meta.ai/docs/muse-code/subscriptions) to check the five-hour and weekly windows without a model turn. Select **Check signed-in client** to refresh ArgusLens. If the CLI shows percentages but ArgusLens still has no reading, report the CLI version and the message shown in ArgusLens. Keep account details and raw output private.

If Meta approves the device but Muse cannot save the sign-in, check that your macOS login keychain is available and unlocked before selecting **Connect and check** again.

| What you see | What to check |
| --- | --- |
| CLI not found | Install the official tool for this monitor. Confirm its version in a terminal. If you use a custom directory, make sure the desktop process can see it on PATH and reopen ArgusLens. A shell alias or a Windows batch file alone cannot be used. |
| Version or launch problem | Update the CLI and confirm that it starts. For Muse, check that `muse --help` lists `usage`. ArgusLens stops before the usage command if support cannot be verified. |
| Sign-in unconfirmed | The account has not been verified. Follow the setup steps for the selected connection method. For an expired private session, disconnect and connect again. |
| No allowance or expired reading | Confirm the subscription in the original client and retry. A missing allowance is unknown. A measured zero means the allowance is exhausted. |
| Unexpected response, insufficient access or service failure | Check the selected product, region, permissions and client version. Retry later for a timeout, rate limit or service outage. A previous successful timestamp identifies an older reading. Its figures are excluded after failure. |
| No catalog or unverified models | Local history and the public Models.dev list do not establish access. A successful subscription check can have no model list. A successful API listing can contain zero models. Neither tests inference. |

## Connect without copying a key

In **AI provider connections**, select an account. A successful check only confirms what that monitor can read. It does not authorize inference, transfer subscription credits to an API account or enable routing.

- **OpenRouter** offers [browser authorization](https://openrouter.ai/docs/guides/overview/auth/oauth) when no key is saved. Choose **Sign in with OpenRouter** and review the workspace, spending limit and expiry. The browser shows a localhost callback with a temporary port. Approval creates a spending-capable key. ArgusLens encrypts it locally and checks the key budget and available credits. Remove a saved key before connecting another account. Removing it locally does not revoke it. Manage or revoke keys at [OpenRouter](https://openrouter.ai/keys), including after an interrupted exchange.
- [Guided client setup](#guided-client-setup) offers sign-in through supported official tools. Finish in the system browser within three minutes. This can change the account used by other CLI sessions. If the CLI needs terminal interaction, run [codex login](https://developers.openai.com/codex/auth) or [claude auth login](https://code.claude.com/docs/en/cli-reference) yourself. Check the account status after the automatic refresh.
- For an existing local login, choose **Check signed-in client**. Follow the client instructions below or sign in to DeepSeek Harness Desktop. GitHub Copilot uses [copilot login](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) in a terminal. In [Kimi Code](https://github.com/MoonshotAI/kimi-code), run `kimi login --region mainland-cn` or `kimi login --region global` for your account.
- [Google OAuth](https://ai.google.dev/gemini-api/docs/oauth) requires a registered application and consent configuration. This build uses a Gemini API key. [Vercel OIDC](https://vercel.com/ai-gateway) authenticates project workloads. [OpenCode Go](https://opencode.ai/docs/go/) supports sign-in within OpenCode. These flows do not supply credentials to the corresponding ArgusLens monitors.

## Check Codex

Local history remains visible even when an account check fails. In **Subscription & quota**, open **Manage accounts** and select **AI provider connections**. Choose **Codex**. Use **Check signed-in client** first. ArgusLens looks for a standalone CLI, including NVM installations on macOS and Linux. If none is found, it checks the registered Windows Store app or the Codex executable bundled with ChatGPT.app or Codex.app in /Applications or ~/Applications on macOS. It supports the legacy flat executable and current bundled CLI layouts.

**No readings available** means the monitor has no data yet. For Codex, use the account detail to narrow down the cause.

- **Pending** with **Codex CLI not found** means ArgusLens could not find an executable to check. On Mac, put the updated ChatGPT app with Codex in Applications. ChatGPT Classic alone is insufficient. Alternatively, use **Codex CLI ↗** to open the [official installation guide](https://developers.openai.com/codex/cli). Sign in to Codex with the intended ChatGPT account and select **Check signed-in client** again. On Windows a manual check retries Store discovery immediately.
- A **Get-AppxPackage** or **launch** failure means Windows package discovery or process startup failed. **initialize**, **account/read** and **account/rateLimits/read** identify the last step attempted. Retry a failed check before changing accounts.
- **Codex CLI signed out** refers to the selected client. Choose **Sign in with Codex** only if you want to sign in there. An API key or Amazon Bedrock account cannot provide the ChatGPT subscription windows. Use the intended ChatGPT account and check again.

ArgusLens reads subscription windows through the compatible local Codex app-server in the signed-in desktop app or standalone CLI. The regular ChatGPT desktop chat view and ChatGPT web page do not expose this local account-reading interface. The check does not copy authentication credentials or send prompts.

## Local client accounts

Open **Subscription & quota** after signing in. ArgusLens checks local clients at startup and once a minute. Select **Sync now** for an immediate check. Find the setup notes for each client under **AI provider connections**. These checks do not change routing or send prompts.

- **GitHub Copilot** requires a compatible standalone `copilot` CLI on PATH or in a common install location. Sign in through the CLI. The [account quota interface](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/usage-and-billing) reports the remaining percentages and reset dates it has for premium requests, chat and completions. Unlimited categories are excluded from the minimum.
- **Kimi Code** uses a current Kimi Code login in `~/.kimi-code` or `KIMI_CODE_HOME`. ArgusLens checks for a single supported local OAuth file. If both regions have saved logins, select the region during guided setup or launch ArgusLens with `KIMI_CODE_BASE_URL=https://api.kimi.ai/coding/v1` for global or `KIMI_CODE_BASE_URL=https://api.kimi.com/coding/v1` for mainland China. If multiple logins remain, select a dedicated home with `KIMI_CODE_HOME`. A regional login is never retried against a different endpoint. Reopen Kimi Code to renew an expired login. Kimi API cash balances remain separate.
- **Claude Code** uses `claude auth status`. To display recent limits, open **Claude Code** in account settings and select the text under **statusLine · settings.json**. Merge its `statusLine` property into your Claude Code user settings and restart Claude Code. The command requires Node.js. To apply the updated percentage formatting to a previously installed status line, update the command in your settings. If you already use a [custom status line](https://code.claude.com/docs/en/statusline), preserve it and integrate the numeric fields into your existing script instead of replacing it. Quota appears only when Claude Code supplies rate limits. After a minute without a fresh observation the app waits for the next one. Remove the added property to stop sharing limits.
- **Cursor** shows a masked local account hint until you choose **Sign in to Cursor** in the card or account settings. Sign in on the official site in the separate window. Once the dashboard confirms your account, the window closes and ArgusLens checks the signed-in account immediately, on startup and every minute. The account may differ from the editor cache. The card shows the reported remaining percentage, plan, included spending, limit, extra spending and reset date when available. A missing quota stays unavailable. The dashboard interface is unofficial and can change. Use **Disconnect** in account settings to stop checks and clear the local web session.

## Optional desktop quotas

Open **Subscription & quota → Manage accounts → AI provider connections**. Search by account or by the connection method shown under its name.

- **Local sign-in** reuses a signed-in client after you choose **Connect and sync**. The client may supply quota without an email or account name.
- **CLI profile** needs a named local Tencent Cloud profile. Configure it in the CLI first.
- **Web sign-in** opens the provider site in an isolated window. A local Cursor email is only a hint.
- **API key**, **Billing token** and **Team key** identify the credentials you enter in the [provider key settings](#provider-keys-and-readings). The new key connections require a valid reading before ArgusLens saves a replacement.

ArgusLens checks these connections once a minute. Choose **Disconnect** to stop a client check or **Pause monitoring** to suspend it. A failed check, a passed reset or a reading at least one minute old removes the new quota from the main page. Check account settings for errors and use **Sync now** to retry. A zero balance remains visible. A connected account can provide just one metric, such as points, with no cash balance or reset date.

| Account | Setup and scope |
| --- | --- |
| Grok Build (shared) | Install the [Grok Build TUI](https://docs.grok.com/build/agents-window/help/getting-started/install) separately from the Agents Window or Grok Bot. Run `grok login` to sign in. Version 2 reports its weekly or monthly pool. If the CLI leaves the period unnamed, the reading shows the remaining percentage and reset under Subscription. Version 1 uses an unambiguous first-party login in `~/.grok/auth.json` to query SuperGrok billing. An explicit extra balance appears separately. Chat, Bot and Build shares are never added together. |
| Meta Muse App | Choose **Connect and sync** and sign in to [muse.ai](https://muse.ai/) in the separate window. The desktop app name helps ArgusLens find this connection. Your first check needs a web sign-in even if you use the native app. The [personal agent subscription](https://www.meta.com/help/subscriptions/1021145227643680/) has its own weekly reading. Plan, reset time, remaining tokens, extra balance and billing period end appear when available. |
| Meta Muse Code | Run `muse login` in the separate [Muse Code CLI](https://dev.meta.ai/docs/muse-code) 1.4.20 or later with [subscription access](https://dev.meta.ai/help/subscriptions/what-is-a-muse-code-subscription). ArgusLens reads the session and weekly allowances that `muse usage --json` supplies. A response of `no_allowance` means no subscription reading is available for this account. It does not mean 0% remaining. The chat app and API spend are outside this check. |
| Cursor | Choose **Sign in to Cursor** to authorize a persistent dashboard session. A confirmed unified X subscription shows one shared weekly pool in place of legacy monthly figures. When both clients supply weekly readings, Grok Build takes priority even if the logins differ. Pause Grok Build to see the Cursor login's pool. |
| Google Antigravity | Install [Antigravity CLI](https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli) 1.5.22 or later and run `agy login` with Google. The app shows the percentage remaining per model group and period. Gemini Apps and AI credit balances are separate. |
| Bailian Coding Plan (CN) | Sign in to the China console in the temporary window. Use an account allowed to view the plan. The console session can carry wider permissions. ArgusLens only requests user information and the latest plan. Pausing, disconnecting or quitting ends the session. Sign in again to resume. |
| Volcengine Ark Coding Plan | Use `arkcli auth login volc-sso` with read access to your personal plan. Session, weekly and monthly windows exclude team seats and Agent Plan. |
| Kiro | Run `kiro-cli login` in the [Kiro CLI](https://kiro.dev/docs/getting-started/installation/). Allow the local SQLite login to query AWS for monthly base credits. Trial, bonus, pooled and overage credits are outside this reading. |
| Windsurf | Sign in to the editor. ArgusLens prefers a signed-in Devin Desktop client and otherwise checks Windsurf. It uses the local editor login to check visible daily and weekly limits and any reported extra USD balance. Hidden daily fields cannot establish weekly quota. |
| Antigravity Model Credits | Connect separately with an eligible personal Google AI Pro or Ultra login. The CLI runs `/credits` in print mode and may start configured MCP servers. The balance is an integer, including zero. When credits are disabled the CLI may omit the balance. ArgusLens never turns on overages. |
| Tencent TokenHub Personal and Hunyuan | Install a current [Tencent Cloud CLI](https://pypi.org/project/tccli/) with TokenHub support. Configure a local `arguslens` profile restricted to `tokenhub:DescribeTokenPlanPersonalPackage`. Connect each product separately. The row shows package-wide credits and expiry. Do not use it as a current-cycle allowance. |
| AIHubMix | Run `aihubmix login` in the [official CLI](https://docs.aihubmix.com/en/api/aihubmix-cli). Its session has management rights. ArgusLens runs `aihubmix me --json` against the official host to read the raw quota and preserve balances below one cent. |
| Qoder Global and China | Sign in to the matching site. View the base credit pool and any reported reset. Shared organizational credits are excluded. |
| StepFun Step Plan (CN) | Sign in on the mainland platform. View the five-hour and weekly allowances or the base subscription credit percentage. |
| WorkBuddy / CodeBuddy | Use the WorkBuddy China sign-in for the shared credit packages. The total covers packages in the dashboard summary. Individual rewards and reset dates can differ. |
| Doubao Membership | Sign in to Doubao China to check personal quota windows. This excludes enterprise seats, campaign gifts and Volcengine Ark. |
| TRAE China | Sign in on the China website to check remaining credits, total capacity and any overage. The summary does not establish individual package reset times or international plan usage. |

Muse App checks the subscription settings on the website without sending a chat message. This web interface can change. A failed check leaves the allowance unknown. The separate window can grant wider account access. ArgusLens keeps that web session locally across restarts and never imports the native app or browser login. Pause or disconnect to clear the local web session. If it expires, disconnect and choose **Connect and sync** again. Muse Code continues to use its own CLI login.

Bailian, Qoder, StepFun, WorkBuddy, Doubao and TRAE China use separate temporary sign-in windows. Choose **Connect and sync** and complete sign-in there. These sessions can carry broader access. The app checks for a reading every five seconds during sign-in for up to five minutes. Close the window to cancel. Pausing, disconnecting or quitting clears the session. If login expires, disconnect and reconnect. Some external login flows may be unavailable in the private window.

On Mac, use the official installers and check `~/.local/bin`, Homebrew or your absolute PATH. Grok also uses `~/.grok/bin`. Muse supports an absolute `MUSE_INSTALL_DIR` visible to ArgusLens. On Windows, the resolver recognizes the active native Muse binary under `%LOCALAPPDATA%\Programs\muse`, Antigravity and AIHubMix under their local bin folders, and compatible global npm installations of Claude Code, Copilot and Ark CLI. Custom layouts may need a native executable on PATH. Renew expired logins in the original client. Some versions and managed accounts do not expose a compatible reading. Masked identities appear when supplied. ArgusLens keeps these new readings on the desktop and never uses them for routing. See the [provider review](../DESIGN.md#desktop-provider-review) for interfaces, evidence and limitations.

## Provider keys and readings

Choose the region and plan that issued your key. Use an ordinary API key or the indicated subscription key. Only **xAI API prepaid** accepts a dedicated, restricted team management key. Never enter an administrator or full-access key. Each entry has its own credentials. New monitors have no effect on routing.

| Account | Setup | What the row shows |
| --- | --- | --- |
| OpenCode Go | Enter a Go API key. | The lowest remaining percentage across the five-hour, weekly, and monthly windows. |
| Codex | Sign in with your ChatGPT account using a standalone CLI or a compatible desktop bundle. | Quota windows plus the masked account, plan identifier and finite Codex credit balance when available. Expand the desktop entry for details. Credits have no effect on the quota percentage or routing. |
| DeepSeek Harness | Sign in to Desktop. | Masked contact and remaining wallet balances by currency. |
| DeepSeek API | Enter a direct DeepSeek API key. | Paid and granted balances by currency. The router never uses this account. |
| Vercel AI Gateway | Enter an AI Gateway API key. | [Team credit balance and lifetime spend](https://vercel.com/docs/ai-gateway/sdks-and-apis/rest-api) in USD. The balance excludes Token Pass credits. |
| Xiaomi MiMo Token Plan | Enter a mainland personal `tp-` key. | Remaining credits and percentage for the reported period, plus its UTC end shown in your selected time zone. |
| Xiaomi MiMo API | Enter an ordinary `sk-` key. | Spendable funds after removing frozen amounts. Cash, grants and available credit appear separately. |
| Poe | Enter a Poe API key. | Available points across the plan and add-ons. No cash value or reset is assumed. |
| Hugging Face and Hugging Face Organization | Use a fine-grained token with only billing read access for one user or organization. For an organization, enter its slug with its token. Replace broader tokens if a permission check fails. | Shared Hub product credit in USD by account, including the reported billing mode, available breakdown and next credit expiry when supplied. |
| Synthetic | Enter a Synthetic API key. | Weekly remaining percentage and next replenishment when available, otherwise the reported subscription request counter and renewal. |
| Novita AI | Enter a Novita key. | Available USD credit, cash, credit limit and outstanding invoices. |
| fal.ai | Restrict the key to `billing:usage:read`. | USD balance for the calling account. |
| Venice AI | Use a spending-restricted `VENICE_INFERENCE_KEY_` key. | Account USD, DIEM and bundled credits remain separate. Inference access can be blocked independently. |
| Ollama Cloud | Enter an Ollama cloud key. | Included credit or session and weekly windows. Purchased USD credit appears separately. |
| xAI API prepaid | Create a [team management key](https://docs.grok.com/developers/management-api-guide) with only `team-token:endpoint:ListPrepaidBalanceChanges`. Choose **Save and sync**. The app validates the grant and balance before saving the key locally. | Masked team ID and prepaid API balance in USD, including zero. This excludes personal subscriptions, postpaid limits and spending. No reset is assumed. |
| [OpenRouter](https://openrouter.ai/docs/api_reference/limits) | Authorize in the browser or enter a regular key. | Remaining key budget, cap, reset period and spend. Details include the effective budget, daily free requests and account credits when available. |
| [OpenCode Zen](https://opencode.ai/docs/console/api/models) | Use a Console key with model read access. | Connection and visible OpenCode models. Go has its own monitor. |
| [OpenAI API](https://developers.openai.com/api/reference/resources/models/methods/list), [Anthropic](https://platform.claude.com/docs/en/api/models/list), [Google Gemini](https://aistudio.google.com/api-reference/models/list-models) | Use the provider's API key. The OpenAI API entry is independent of Codex. | Connection and visible models only. |
| Moonshot AI / Kimi | Use a [CN](https://platform.kimi.com/docs/api/balance) or [Global](https://platform.kimi.ai/docs/api/balance) platform key. | Available balance, cash and vouchers in CNY or USD respectively. Kimi membership is separate. |
| [Zhipu AI or Z.AI Coding Plan](https://github.com/zai-org/zcode/blob/main/docs/coding-plan-quota-remaining-api.md) | Use the corresponding Coding Plan key. | Remaining five-hour, weekly and MCP allowances when reported. Standard GLM accounts have no monitor here. |
| [Qwen DashScope](https://help.aliyun.com/zh/model-studio/list-quotas) | Select Beijing or Singapore. Enter the workspace ID and a standard Model Studio API key for that workspace. | Per-model request and token rate limits at account and workspace level. |
| MiniMax M Plan | Use a [CN](https://platform.minimax.cn/docs/m-plan/usage-rules.md) or [Global](https://platform.minimax.io/docs/m-plan/usage-rules.md) subscription key. | Five-hour and weekly windows, including exhausted and unlimited states. |
| MiniMax API | Use a [CN](https://platform.minimax.cn/docs/api-reference/models/openai/list-models.md) or [Global](https://platform.minimax.io/docs/api-reference/models/openai/list-models.md) API key. | Connection and visible models only. |

For OpenRouter, **No key limit** says nothing about available credit. The provider reports all-time key spend separately from the remaining amount for the current budget period. If the [account balance request](https://openrouter.ai/docs/api/api-reference/credits/get-remaining-credits) returns **Insufficient access**, the key's own readings remain available.

For **Connection only**, the number is a model count. A plus sign marks a partial list. Open the account and select **Models visible to this key** to search the IDs returned by the provider. A successful list request can return zero models. It does not verify inference access, spending limits or credit. Check the provider console for billing. An unsupported directory entry cannot accept a key.

For MiniMax, select **MiniMax M Plan** with the matching region and subscription key to check the windows your plan reports. **MiniMax API** shows visible models. Check the regional console for prepaid credit.

## Check Qwen limits and local usage

In **Subscription & quota → Manage accounts → AI provider connections**, search for **Qwen**, **DashScope** or **Bailian**. Select the region where you created the key. Copy the workspace ID (starting with `llm-`) and its standard API key from Model Studio, then choose **Save and sync**. Leave both fields blank for a later check or replace them together. Checks run at startup and on manual refresh. They never send a prompt.

Choose **View model limits** and search by model. The count covers models with returned limit entries. A plus sign indicates partial results. Read **Account** and **Workspace** separately. For example, 300 requests / 60 s is a ceiling over 60 seconds. A dash means no supported ceiling was returned. The service does not report how much of that limit is left.

[Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/) can use different accounts. Its [local history](desktop.md#inspect-a-task) works without a saved key. Do not enter OAuth credentials, administrative access keys or dedicated [Coding Plan](https://help.aliyun.com/zh/model-studio/coding-plan-faq) or [Token Plan](https://help.aliyun.com/zh/model-studio/token-plan-usage-quota) keys. Check the matching provider console for prepaid credit and remaining plan allowances. Connecting a workspace does not download its task history.

## Check OpenAI API credits

In account settings, select **OpenAI API** and choose **Sign in to preview grants**. You can also start from the quota card or expanded row. The preview works without an API key. A saved key still checks model visibility on startup and **Sync now**.

1. Sign in to OpenAI Platform in the private window. Select the API organization that received the funds. It may differ from the organization behind your API key. Ask its owner for help if billing is unavailable.
2. On **Credit grants**, check the organization before choosing **Preview grants**. Choose **Keep browsing** to switch organizations. If a redirect is blocked after login, choose **Open Credit grants** to continue in the same session. Right-click a blank part of the page to reopen Credit grants or retry the preview.
3. Review the subtotal for the displayed rows and expand **Grant details** to compare each remaining amount with the original grant. The preview compares the earliest expiry with today in your selected zone and highlights dates within seven calendar days. Received and Expires keep the dates shown by OpenAI. Missing categories show a dash. Without an explicit type, the grant stays **Unclassified**.
4. Choose **Clear** to dismiss the preview. The private session ends when its window closes or after ten minutes. The local preview clears within five minutes or when you leave the view. Sign in again for an updated reading.

This experimental reader supports an English USD table with Received, State, Balance and Expires columns. It cannot establish a whole-wallet balance, read other pages, or tell purchased and promotional funds apart from dates or amounts. It does not run background checks or send alerts. Some sign-in providers may block embedded windows. If sign-in or recognition fails, check [Billing overview](https://platform.openai.com/settings/organization/billing/overview) and [Credit grants](https://platform.openai.com/settings/organization/billing/credit-grants) directly. Mobile shows these links without receiving the preview.

For [subscription credits](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions), the first grant may be prorated. A renewal estimate cannot confirm a new grant or establish when existing credits expire. Signed-in Codex limits are separate.

## Manage monitors

Connection badges show the state of each source. In model details, **Visible to this key** means the provider listed the model for that key. **Unverified** leaves access open. A question mark indicates missing capability information and a cross indicates an explicitly unsupported feature.

Open account connection settings and select a source. **Detected only** and **Can connect** do not grant access. ArgusLens can already check supported clients with existing sessions. Choose **Ignore source** to hide an unwanted detection or **Pause monitoring** to stop checking a connected source. Find either under **Ignored / paused**. Restore a source to allow normal checks again. Use refresh for an immediate check. Restoring never signs in or grants permission.

The choice survives rescans and restarts on this device. It covers the source even when you switch accounts in a client. Codex and OpenAI API have separate controls. Pausing stops quota checks, related alerts and publication of that reading. Other devices keep their own readings. Previously uploaded data can remain visible until this device successfully syncs again. Usage history and any enabled history sharing continue.

Pausing keeps saved keys and external client sign-ins. It clears the Muse App web session and temporary console sessions. Resume first to remove a saved key or disconnect the Cursor dashboard session. Neither monitoring control signs you out of a third-party client or edits OpenCode settings. Paused Go or Codex quota cannot verify a routing choice. Routing can stop if no eligible alternative remains.

ArgusLens checks the local Codex CLI and configured usage monitors at startup and once a minute. Connection-only monitors run at startup and on demand. These checks never run inference or send prompts or project files.

## Read the quota dashboard

Choose **Cards** to compare accounts side by side. The grid fits as many columns as the window allows and keeps cards compact even when a search returns only one or two accounts. Cards in each row share a height and show up to three details. Select **View all** to see all available details for that account. Close the dialog with Escape or the close button. Choose **List** to expand individual accounts and inspect reset times or balances by currency. The list is the default. Up to three accounts expand by default. Larger lists start collapsed. ArgusLens remembers your view and expanded rows separately on this device.

Press `/` to focus the **Account** field below any reset forecasts. Search by account name or monitor ID. Switching between cards and list keeps your search. Bulk actions apply only to matching accounts with details. Clear the field to see all accounts again.

**Resets** shows when the subscription window with the lowest remaining percentage resets. Expand the row or use cards to see each window. Hover over a future reset time for the countdown. **Last checked** shows the latest account check, including failed attempts.

Click anywhere on a row with a chevron or focus it and press Enter or Space. The chevron points right when collapsed and down when expanded. A dot marks an account with no details. Click a card title with a chevron to toggle its details. Cards start expanded and keep their state until you leave the page. **Expand all** changes to **Collapse all** when every matching account with details is open. The action disappears when none have details.

Leave the field blank to check an existing key. Choose **Remove** and confirm to clear that local key and its reading. The dashboard's **Sync now** refreshes the CLI and all configured monitors. The dashboard shows saved API monitors, authorized Cursor accounts and local clients with readings. Configured monitors stay visible when a check fails temporarily. Use **AI provider connections** for initial setup, signed-out clients and detected accounts such as a cached Cursor identity. Use **Ignored / paused** to restore excluded monitors.

In **Subscription & quota**, check remaining quota and reset times in the list or cards. The pace estimate uses a recent reading from the most constrained subscription window. For hourly or weekly windows with a known reset, **At this pace** extrapolates consumption since the assumed window start once at least 10% of the window has elapsed. It assumes a constant rate and no replenishment before reset. Rolling limits and bursts can invalidate this estimate. A matching reset forecast takes precedence. Neither estimate controls routing.

Choose **Cost trends** above either view to open Usage & costs. Choose the trend icon beside a subscription name to filter by provider, even when the row or card is collapsed. Hover over the icon or focus it to check the account name. Select **Back** to return to the same account search and scroll position.

See [cost trends](desktop.md#review-spending-trends) for pricing assumptions and [alerts](desktop.md#manage-alerts) for notification settings.

## Check DeepSeek Harness Desktop

Sign in to DeepSeek Harness Desktop and select **Sync now** in ArgusLens. Expand **DeepSeek Harness** to see a masked phone number or email when available and the combined recharge and bonus balance for each currency. The account reports wallet amounts without a subscription percentage or reset time. The separate DeepSeek API monitor may show the same funds if you use the same account. Neither balance enables routing.

ArgusLens checks the local sign-in at startup and every minute. It uses the default Platform grant from `~/.dsh/.credentials.yaml` or the absolute `DSH_HOME` directory to request your profile and balances from `platform.deepseek.com`. Signing out in Desktop clears the reading on the next sync.

If the profile request returns a [CloudFront block or verification challenge](https://github.com/deepseek-ai/deepseek-harness/discussions/11601), ArgusLens keeps checking the wallet every minute and retries the profile after 15 minutes. Choose **Check signed-in client** to retry immediately. A confirmed wallet balance of zero remains visible. **Last known contact** shows the time and masked contact from a successful ArgusLens check within the past hour for the same sign-in. This history stays in memory and clears when you pause monitoring or close ArgusLens.

## Browse the model catalog

In **AI provider connections**, choose **Online catalog** to browse the [Models.dev public catalog](https://github.com/anomalyco/models.dev). Select a provider to see its models. Search within the list or use **Show more models**. Local sources and Models.dev can both appear on the same model. A listing does not confirm access, a connection or quota support.

Context and maximum output are token counts. Input and output prices are base estimates in US dollars per million tokens. Discounts, caching and longer contexts may change the actual price. The list also shows reasoning, tool calling and multimodal support. A dash indicates missing information. Zero is a reported price.

ArgusLens downloads the public catalog at first launch and refreshes it daily while open. The request sends no account, project or search data. **Update catalog** checks immediately. If an update fails, the dialog keeps the last successful snapshot and shows its timestamp. Without a snapshot, local discovery and built-in entries still work.
