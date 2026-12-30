# Contributor instructions

These instructions apply to the entire ArgusLens repository. Read [README.md](README.md) for usage and [DESIGN.md](DESIGN.md) for process boundaries and routing behavior.

## Record every project change

Read [Project_SSOT.md](Project_SSOT.md) before starting work. Add a dated English entry in the same commit as each project change, including documentation, tests, configuration, and build changes. Follow the format in that file. Before committing, compare the entry with the staged diff to confirm the date, scope, and effects are accurate.

Follow the [commit check setup](README.md#commit-checks) in a fresh checkout. Stage the record with the other changes and run `npm run check:ssot` before committing. Resolve failures without bypassing the hooks. Preserve both parent histories when recording a merge.

## Attach every pull request to the current Codex chat

Immediately after creating a pull request, including a draft, call `mcp__codex_app__attach_pull_request` with its full GitHub URL, regardless of which tool or command created it. Verify that the returned attachment URL matches the PR before reporting success or merging. If attachment fails, retry. If the tool is unavailable or the retry fails, share the PR link and clearly report that the chat attachment is unconfirmed.

## Write every commit message

Use the commit subject format for PR titles and aim for 60 characters or fewer. This is a guideline. The final subject, including the type prefix and GitHub's ` (#NUMBER)` suffix, must fit within 72 Unicode code points. After editing a title, wait for the latest `ssot` run and compare the merge dialog's first line with the checked title and suffix.

Before merging a GitHub PR, verify that the squash preview adds exactly one dated record relative to the current base. Follow the squash instructions in README.md and verify the resulting push check.

Follow the [Areone Commit Message Guide](https://github.com/AreoneDev/Areone-Development-Handbook/blob/main/Guidance/Commit_Message_Guide.md) and the [ArgusLens examples and type definitions](README.md#commit-messages). Apply these rules to every message you write, including merge, squash and revert messages.

- Keep each commit focused on one logical change. Split unrelated work and give each commit its own change record.
- Write `<type>: <short summary>` in English. Choose the type that best describes the diff from `feat`, `fix`, `refactor`, `perf`, `docs`, `style`, `test`, `chore`, `build`, `ci`, `ops` and `revert`.
- Start the summary with an imperative verb. Name the specific change and make its purpose clear. Aim for 50–72 characters on the first line, including the prefix. Keep shorter subjects when they convey the change clearly.
- For larger changes, use an optional body with `- ` bullets to explain details and motivation.
- Before committing, verify that tests and compilation pass, inspect the staged diff for debug code and secrets, and review the message against the diff. Check the type, wording, rationale and scope yourself even when the format checks pass.

## Project language

- Write all new and revised project content in natural English. This includes documentation, code identifiers, comments, UI labels, dates and number formats, dialogs, errors, log messages, agent templates, test descriptions, package metadata, workflows, commit messages, and pull request text.
- The English requirement has one documentation exception. Keep `README.md` as the English default with a Simplified Chinese language link. Maintain `README.zh-CN.md` and its screenshot in Simplified Chinese. Keep both editions in sync and use synthetic data for screenshots.
- Preserve external identifiers and contracts exactly, including model IDs, provider names, hook names, schema fields, file paths, and IPC keys.
- Keep user data in its original language. Never translate stored prompts, session titles, directories, account data, or provider responses. Keep the agent's ability to answer users in their language.
- Preserve multilingual input recognition. Use Unicode escapes for non-English matching patterns and compatibility fixtures. Explain their purpose in English and test the resulting behavior. Do not encode non-English interface copy as escapes.
- Review all tracked text for language consistency before committing. Check UI formatting and error paths as well as visible labels.

## Work safely

- Use Node.js 24 and npm. Install dependencies with `npm install`. Run commands from the repository root. Keep application code in `src/`, tests in `tests/` and tooling in `scripts/`. Follow the existing ES module conventions.
- Keep database reads read-only. Use temporary SQLite databases, mock hooks, and synthetic account data for tests. Never use personal credentials or change a user's OpenCode configuration during validation.
- Keep network and filesystem access in the main process or plugin. Preserve the narrow preload API, sandbox, and IPC sender checks.
- Keep routing opt-in. Preserve backup and restore checks, quota freshness rules, provider restrictions, and explicit consent for free fallback. Never add direct paid fallback or log keys and prompt bodies.
- Update the usage and design documents when behavior changes. Keep `src/opencode/template.json` and the legacy instruction replacement in `src/main/routing.ts` consistent.

## Dispatch installer builds

Every push to `main`, including a merged pull request, automatically starts both installer workflows. Avoid duplicate runs. Dispatch a workflow manually only when the user explicitly requests an installer build. Use `gh workflow run package-macos.yml --ref main` for Mac and `gh workflow run package-windows.yml --ref main` for Windows. Dispatch both manually only when requested. A merge, a push or a request to check status does not authorize a dispatch. Verify the requested runs and report the artifact links.

## Verify changes

1. Run `npm test` for policy decisions, simulated OpenCode hooks, SQLite snapshots, and quota parsing. Add regression cases for changed behavior.
2. Run `npm run compile` to check bundling. For UI changes, inspect all affected pages at 940 x 650 and 1250 x 820 with mock data. Check long labels, empty states, and errors. A normal `npm start` uses real account services and local data.
3. For packaging changes, run `npm run packapp` on the target platform. It runs tests and compiles before building without publishing.
4. Inspect the staged diff and run `git diff --cached --check`. Exclude dependencies, generated bundles, installers, local account files, and logs.

## Licensing and release checks

Keep accurate copyright and original project notices. Mark new ArgusLens source files with the original project URL and SPDX-License-Identifier: MPL-2.0 using valid comments after any shebang. Use NOTICE for formats without comments and for the files listed there whose exact bytes identify the approved mobile backend. Respect other authors' rights and preserve third-party notices. Do not label generated files or third-party artwork as original code.

Review bundled dependencies, license texts and artwork provenance when changing distribution inputs. Update THIRD_PARTY_NOTICES.md and check the packaged runtime notices. For releases, confirm that About identifies the exact publicly accessible source revision on both platforms. Do not apply Exhibit B or impose interface credits.
