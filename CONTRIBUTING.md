<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# Contributing to ArgusLens

[ArgusLens](README.md) · [Commands](#commands) · [Commit checks](#commit-checks) · [Commit messages](#commit-messages) · [Installer builds](#installer-builds) · [Mobile deployment](docs/deployment.md)

## Run from source

To run from a checkout, use Node.js 24 and npm in the repository root. Mac builds also use Swift and CryptoKit from the Xcode command line tools.

```sh
npm install
npm start
```

Running the app uses your local sessions and account services. For validation, use the mock tests below. Follow [the contributor instructions](AGENTS.md) and set up [commit checks](#commit-checks) before making changes.

## Development

Run all npm commands from the repository root. The desktop app and the optional OpenCode plugin run in separate processes. See [Process boundaries](DESIGN.md#process-boundaries) for their interfaces and storage rules.

| Directory | Contents |
| --- | --- |
| `src/main/` | Electron startup, IPC handlers, local storage, database reads, quota refresh and routing setup. |
| `src/preload/` | The sandboxed bridge to the desktop app. |
| `src/renderer/` | React entry point, page components, preference hooks, styles and image assets. |
| `src/shared/` | IPC channel names, translations and task calculations shared by the desktop processes. |
| `src/opencode/` | OpenCode hooks, routing policy and the agent template. |
| `tests/` | Offline tests and temporary fixtures. |
| `scripts/` | Build and commit checks used locally and in CI. |
| `.githooks/` | Git entry points for commit and merge checks. |

## Commands

| Command | Result |
| --- | --- |
| `npm test` | Runs offline policy, mock CLI and hook, SQLite, quota, release and commit checks. Installer ZIP tests use Python 3.8 or later. On Windows they look for `py -3`, `python` or `python3` and report a skip if none is available. |
| `npx --no-install electron tests/analytics-ui.mjs` | Checks Usage & costs after compilation with synthetic usage and subscription readings. |
| `npx --no-install electron tests/intelligence-ui.mjs` | Checks Intelligence offline after compilation. |
| `npm run test:records-ui` | Compiles the app and checks routing badges, filters and table layout in both languages using synthetic logs in an offscreen Electron window. |
| `npm run test:task-ui` | Compiles the app and checks task tables, scrolling and alignment across all four pages in both languages with mock data in an offscreen Electron window. |
| `npm run test:mobile-auth-ui` | Checks sign-in, error, registration, profile and sign-out layouts, focus and input retention when switching languages at four sizes in a hidden Electron window. Uses a temporary build and simulated Auth responses. |
| `npx --no-install electron tests/openai-window-ui.mjs` | Tests private window isolation and grant previews using simulated HTTPS pages. |
| `npm run test:quota-ui` | Compiles the app and tests quota row interactions and card layout in a hidden Electron window with mock accounts. |
| `npm run check:types` | Checks TypeScript for the Electron main process, preload and renderer entry points without emitting files. |
| `npm run compile` | Builds the Electron bundles and copies renderer and plugin resources into `out/`. |
| `npm start` | Compiles and launches Electron with the current user's data. |
| `npm run packapp` | Tests, compiles, and packages the current platform into `dist/` without publishing. Windows uses NSIS and macOS uses DMG. |

After moving from the previous layout, run `npm run compile` before launching Electron directly. The build no longer reads bundles from the repository root. Installed plugins, language preferences, quota views and account files need no migration.

## Commit checks

Run `npm run hooks:install` once in a new checkout to point Git at `.githooks`. If you already use custom hooks, integrate the tracked hooks into your existing setup instead. Git does not enable repository hooks when cloning.

For every commit, add a dated heading and a specific bullet at the top of the [change history](Project_SSOT.md#change-history). Stage the file with your other changes. The pre-commit hook runs automatically. Use `npm run check:ssot` to check the staged version manually. The date must match the committer's local calendar date.

For a merge commit, use `git merge --no-commit`, retain both histories, add an entry for the merge, stage the result, and run `git commit`. The merge hook pauses automatic merge commits for this step. Fast-forward updates create no new commit.

For GitHub pull requests, prepare one logical change and one new entry relative to the target branch. The `ssot` job checks individual commits, the merged tree and the predicted squash subject when a PR opens, changes title, reopens or receives new commits. Wait for the latest run after an edit even if the commit ID stays the same.

Use the commit subject format for PR titles. Aim for **60 characters or fewer** to leave room for GitHub's suffix. The hard limit is **72 Unicode code points** including the type prefix and ` (#NUMBER)`. For example, ` (#71)` leaves 66 for the title and ` (#100)` leaves 65. To preview a committed branch updated with the latest base, substitute the actual PR number and title in this shell command.

```sh
PR_NUMBER=71 PR_TITLE='feat: filter mobile Intelligence by date' \
  node scripts/check-ssot.mjs --squash "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
```

Split unrelated changes into separate PRs. Use **Squash and merge** after the checks pass and confirm the entry date still matches the merge date. A regular GitHub merge creates an extra commit without its own entry.

PR #12 combined three entries in `07b2111`. The range checker validates those three entries in sequence only for that exact commit. Later commits still require one new entry each.

The `commit-msg` hook checks the first line of your message. The [commit checks workflow](.github/workflows/check-ssot.yml) verifies both the message and the change record for each new commit in branch pushes and pull requests, including commits made without hooks. For new topic branches and unavailable previous tips, it checks only commits outside `origin/main`. It excludes `cb32933` and its ancestors so that a new branch can include history from before these rules.

### Repository settings for squash merges

Once the updated workflow is on `main`, keep the existing strict GitHub Actions check `ssot` required. Verify a title-only edit triggers it. Set the default squash title to the PR title for both single- and multi-commit PRs. An administrator can run the following from this checkout, preserving the current message body setting and branch protection.

```sh
gh api --method PATCH 'repos/{owner}/{repo}' -f squash_merge_commit_title=PR_TITLE
gh api 'repos/{owner}/{repo}' --jq .squash_merge_commit_title
```

Until the setting changes, GitHub can use a lone commit's subject. Always compare the final first line with the checked PR title plus suffix. CI cannot see manual edits in the merge dialog. The push check reports violations after the merge.

For server-side enforcement, first test a branch ruleset on a temporary branch. Reject commit messages matching `^[^\r\n]{73}` to limit only the first line. Test multiline bodies, manual overrides and branch updates before targeting `main`. GitHub [metadata restrictions](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository) can also reject intermediate commits, including merge subjects that CI exempts.

## Commit messages

Follow the [Areone Commit Message Guide](https://github.com/AreoneDev/Areone-Development-Handbook/blob/main/Guidance/Commit_Message_Guide.md). Write an English subject in the form `<type>: <short summary>`. Start the summary with a command such as `add`, `fix` or `remove`. State what changed and why. Keep each commit focused on one logical change.

| Type | Use for |
| --- | --- |
| `feat` | A new capability |
| `fix` | A correction to existing behavior |
| `refactor` | Code restructuring that preserves behavior |
| `perf` | Faster execution or lower resource use |
| `docs` | Guides, comments or diagrams |
| `style` | Formatting changes that preserve behavior |
| `test` | New or revised tests |
| `chore` | Other project maintenance |
| `build` | Dependencies, versions, build tools or configuration |
| `ci` | Automation for integration or delivery |
| `ops` | Deployment, monitoring or infrastructure |
| `revert` | Undoing a previous change |

Aim for 50–72 characters on the first line. The guide includes shorter examples, so the checks accept shorter subjects. They require a listed lowercase type, a colon, one space and a nonempty summary. The 72-character limit includes the prefix. For larger changes, an optional list of bullets can explain the reasons and effects.

```text
fix: include older sessions in the task overview totals

- Count calls beyond the recent list so totals cover the full history.
- Keep the timeline limited to recent calls for quick navigation.
```

Before committing, run `npm test` and `npm run compile`. Check the staged changes for debug code, passwords and other secrets. Authors and reviewers should compare the message and change record with the diff to verify the type, imperative English wording, purpose and scope.

Edit local merge and revert subjects to follow the same format. Check the final squash subject on GitHub, including any PR number. CI allows GitHub's default pull request and branch update titles only for two-parent merges attributed to GitHub. These merges still need their own dated change record.

Write contributions in English. When updating [the English README](README.md), update its [Simplified Chinese edition](README.zh-CN.md) too. Keep the language links and use the matching interface language for each screenshot. See [AGENTS.md](AGENTS.md) for contributor instructions and [DESIGN.md](DESIGN.md) for architecture, routing behavior, and storage details.

## Installer builds

Every push to `main`, including a merged pull request, automatically starts both installer workflows. To rebuild one or both platforms, choose **Run workflow** on `main` in GitHub Actions or ask a repository-connected agent.

- [Package ArgusLens for macOS](.github/workflows/package-macos.yml) builds an Apple Silicon DMG on the dedicated `arguslens-mac` runner. Only PengyuW007 can start a manual build. Keep the Mac signed in, awake and online. The local `package-arguslens` command checks the requested revision, builds in a temporary sandbox and verifies the app signature and disk image.
- [Package ArgusLens for Windows](.github/workflows/package-windows.yml) builds a Windows x64 installer on a GitHub-hosted runner.

[Schedule macOS recovery](.github/workflows/macos-schedule.yml) gives the dedicated Mac 90 seconds from the original request. If it is still waiting, [Recover macOS installer](.github/workflows/macos-fallback.yml) joins the GitHub-hosted Apple Silicon queue. The original Mac can still pick up the job during any hosted wait. A running local build keeps its normal build timeout. Local failure or a stalled worker also qualifies for recovery.

If GitHub fails a hosted queue before assigning a runner, the scheduler can try twice more. A cancelled workflow or a failed hosted build ends recovery. A newer main tip or owner request supersedes older queues. Windows runs independently.

Look for `ArgusLens-macos-arm64` on the successful original or recovery run. The scheduler has no installer. The losing queue may show a cancellation. To stop a pending request, cancel the original Mac run while it is active or the active recovery run after handoff. For a separately authorized rebuild, start a fresh **Package ArgusLens for macOS** request on `main`. The scheduler accepts only first attempts and only the scheduler can authorize the recovery workflow.

Each workflow uses the version in `package.json` and retains its installer artifact for seven days.

## Stable desktop releases

Every push to `main`, including documentation changes, keeps both daily builds running. Pushes, merges and packaging never publish a GitHub Release. Follow the [stable release checklist](RELEASE.md) to promote a reviewed pair from one main commit with a separate owner dispatch. The [release workflow](.github/workflows/stable-release.yml) defaults to anonymous verification. It does not rebuild installers or enable mobile links.

Published releases use `ArgusLens-macos-arm64.dmg` for Apple Silicon and `ArgusLens-windows-x64.exe` for Windows x64. Compare downloads with the release's `SHA256SUMS` and confirm the corresponding source revision in About. See [recovery and verification](RELEASE.md#recovery) if a check fails.

After both public installer links have been verified and enabled, the mobile device guide can offer a stable download without a GitHub account. Until then, keep the [build links](src/mobile/device-guide/downloads.ts) in place.

## Application icons

The desktop app, installers and mobile home screen use the mint A with a lens. Existing home screen shortcuts may keep the previous icon until the OS refreshes it. If necessary, remove the shortcut and add it again.

Edit [the vector master](src/renderer/assets/logo.svg) and run `npm run icons` to refresh the mobile PNGs. Keep these files together. Desktop compilation generates the Windows ICO and macOS icon source under `out/icons`. See [brand guidance](TRADEMARK.md).

## License and source

Copyright 2026 PengyuW007. [ArgusLens](https://github.com/PengyuW007/arguslens) uses the [Mozilla Public License 2.0](LICENSE) (MPL-2.0). Commercial use and sale are allowed. When distributing covered source, keep it under the MPL and preserve applicable notices. When distributing executables, tell recipients how to obtain the corresponding covered source, including your modifications, under the MPL by reasonable means in a timely manner for no more than the cost of distribution. Independent new files containing no covered code may use other licenses. See the [Mozilla FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/).

Choose **Settings → About ArgusLens** on desktop or **ArgusLens → About ArgusLens** on mobile for copyright, offline license text, third-party notices and **Source code**. Copy the desktop address into a browser or follow the mobile link. Local builds with uncommitted code or unknown revisions identify themselves as local. Do not distribute these builds without providing matching source.

Before release, verify the full commit URL works for recipients and retain access to that revision. Forks should update the distribution URL in [scripts/legal.mjs](scripts/legal.mjs) while preserving original attribution. Review [NOTICE](NOTICE), [brand guidance](TRADEMARK.md) and [third-party notices and open provenance questions](THIRD_PARTY_NOTICES.md).
