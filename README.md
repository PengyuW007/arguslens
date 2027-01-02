# ArgusLens

**English** · [简体中文](README.zh-CN.md)

ArgusLens tracks token usage, estimated costs and subscription quotas for AI coding tools. It reads local history from OpenCode V2, Codex, Qwen Code, MiniMax Code and DeepSeek Harness.

[Windows and macOS](#quickstart) · [Open on your phone](https://arguslens-mobile.pages.dev/) · [Documentation](#documentation) · [Contributing](CONTRIBUTING.md)

![ArgusLens showing 30 days of sample token usage by model, provider and day](docs/usage-overview.png)

- [Trace a task](docs/desktop.md#inspect-a-task) to see which models handled each call and how many tokens they used.
- [Compare projects](docs/desktop.md#analyze-local-usage) by cost, cache hit rate and response time.
- [Set alerts](docs/desktop.md#manage-alerts) for low balances, low quota and upcoming resets.

## Quickstart

<a name="installer-builds"></a>

### Windows and macOS

**Version 0.1.0 is a preview.** Sign in to GitHub with repository read access. Download and extract the ZIP under **Artifacts** from a successful `main` run. Downloads expire after seven days.

| Platform | Download | Install |
| --- | --- | --- |
| Windows x64 | [Windows builds](https://github.com/PengyuW007/arguslens/actions/workflows/package-windows.yml) · `ArgusLens-windows` | Run the unsigned EXE installer. |
| Mac with Apple silicon | [Mac builds](https://github.com/PengyuW007/arguslens/actions/workflows/package-macos.yml) or [recovery builds](https://github.com/PengyuW007/arguslens/actions/workflows/macos-fallback.yml) · `ArgusLens-macos-arm64` | Open the DMG and drag ArgusLens into Applications. The app has an ad hoc signature and no Apple notarization. |

Choose **Use locally only**, open **Task scheduling** and select a session. Viewing [local history](docs/desktop.md#local-history) requires no account or API key.

<a name="connect-a-provider"></a>

### Check your quota

Open **Subscription & quota**. Select a client under **Found on this device** to finish setup. After signing in, switch back to ArgusLens to recheck pending local connections. For other providers, open **Manage accounts → AI provider connections** and choose **Add connection**.

- **Meta Muse App** — Choose **Connect and sync** and sign in to [muse.ai](https://muse.ai/) in the separate window. ArgusLens remembers this web session and shows the weekly allowance separately from Muse Code. Pausing or disconnecting clears the session. See [desktop quotas](docs/providers.md#optional-desktop-quotas).
- **Grok Build, Muse Code and other supported tools** — Select **Install and connect** or **Connect and check**. Approve the official sign-in in your browser if prompted. See [guided client setup](docs/providers.md#guided-client-setup) for platforms and limits. Muse Code can list models even when Meta returns no subscription allowance. Copilot can report automatic selection without naming a specific model.
- **Codex** — Sign in to Codex with your ChatGPT account, then choose **Check signed-in client**.
- **API key** — Check the [required permissions](docs/providers.md#provider-keys-and-readings), enter the key and choose **Save and sync**. Never use an administrator key.

**Subscription & quota** shows available balances and reset times. Some providers only confirm access.

<a name="use-your-phone"></a>

### Use ArgusLens Mobile

[Sign in on your phone](https://arguslens-mobile.pages.dev/) with GitHub, Google or email.

- **Desktop sync** — Open the desktop **ArgusLens** menu and review sharing. If [sync is available](docs/desktop.md#desktop-account-and-sync), choose **Sign in and sync this computer**. Use the same account and keep the app open.
- **Phone only** — Open **ArgusLens → Account & devices → Manage AI accounts**. Authorize supported providers separately through the [mobile proxy](docs/mobile.md#connect-providers-on-mobile). Codex readings require desktop sync.

## Privacy and controls

Desktop keys are encrypted locally. Account checks send no prompts or project files. Optional sync shares balances, quotas and usage details, including per-call token counts. Conversations and desktop keys stay local. Stopping sync leaves the last uploaded snapshot available.

<a name="optional-opencode-routing"></a>

ArgusLens starts in **Monitor only** mode. [OpenCode routing](docs/routing.md) changes your global configuration after backing it up. Free fallback requires explicit consent. Charges are still possible.

<a name="usage-values"></a>

## Documentation

[Desktop guide](docs/desktop.md) · [Provider connections](docs/providers.md) · [Mobile guide](docs/mobile.md) · [Cost estimates](docs/desktop.md#review-spending-trends) · [Usage values](docs/desktop.md#usage-values) · [Design](DESIGN.md)

## Feedback and contributing

[Report a problem or request a feature](https://github.com/PengyuW007/arguslens/issues). Include your operating system and the revision from **About ArgusLens → Source code**. Omit credentials, prompts and account details.

<a name="development"></a>
<a name="commit-checks"></a>
<a name="commit-messages"></a>
<a name="mobile-pages-releases"></a>

[Run from source](CONTRIBUTING.md#run-from-source) · [Commit checks](CONTRIBUTING.md#commit-checks) · [Commit messages](CONTRIBUTING.md#commit-messages) · [Mobile Pages releases](docs/deployment.md#mobile-pages-releases) · [Release checklist](RELEASE.md) · [History](Project_SSOT.md#change-history)

## License and source

Copyright 2026 PengyuW007. [ArgusLens](https://github.com/PengyuW007/arguslens) is licensed under [MPL-2.0](LICENSE). See [distribution requirements](CONTRIBUTING.md#license-and-source), [NOTICE](NOTICE), [third-party notices](THIRD_PARTY_NOTICES.md) and [brand guidance](TRADEMARK.md).
