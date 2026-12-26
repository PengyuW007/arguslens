<!-- Copyright 2026 PengyuW007
https://github.com/PengyuW007/arguslens
SPDX-License-Identifier: MPL-2.0 -->

# Stable desktop releases

Use [Stable desktop release](.github/workflows/stable-release.yml) only with explicit authorization for a specific version and commit. It promotes existing installers. The workflow never builds, dispatches packaging, changes repository settings or deploys mobile code. The default operation is a read-only check of an existing release.

## Before the first release

1. Protect `main` with branch protection or rulesets. The workflow checks the protected flag and current tip, but cannot assess the strength of the rules. Review changes to workflows, packaging, runner controls and release scripts. Configure the `stable-release` environment for the `main` branch only, with an appropriate reviewer. Confirm the repository permits the job's GitHub token to publish releases and create version tags. Restrict updates and deletions of `v*` tags. Keep other publishers idle throughout a release.
2. Enable [immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) before publishing. Verify the setting manually before each dispatch. The [settings endpoint](https://docs.github.com/en/rest/repos/repos#check-if-immutable-releases-are-enabled-for-a-repository) needs administration access, which the workflow does not request. The public check requires an immutable result.
3. Resolve the outstanding artwork permissions and dependency provenance in [third-party notices](THIRD_PARTY_NOTICES.md) before redistribution. Review the exact dependency versions and notices for both builds. Keep the corresponding source publicly accessible. A passing workflow cannot establish redistribution rights.
4. Choose a version approved for stable distribution. The current README identifies 0.1.0 as a preview. Reconcile that designation and the version in `package.json` in a separate reviewed change before the first release. Publication does not bump versions.

## Review and publish

1. Record the previous stable version, commit, asset names and SHA-256 values for recovery. For the first release, record that there is no predecessor. Check that the new `vX.Y.Z` is strictly higher than every published stable version and has no release, draft or Git tag.
2. Record the full lowercase 40-character SHA at the tip of the public upstream `main`. Wait for the existing Mac and Windows jobs for that exact commit. Use their **run IDs** from `/actions/runs/<id>`, not job numbers. Only first attempts from pushes or owner dispatches qualify. The workflow checks IDs, paths, job names, runner labels and successful completion. Review the release checks whenever a build job or runner label changes. For hosted Mac recovery use the recovery run ID. Its successful job must identify the original Mac run and the same SHA. An observer that merely finished watching has no installer.
3. Review the seven-day Actions artifacts on isolated test systems. Expect only `ArgusLens-X.Y.Z-arm64.dmg` and `ArgusLens Setup X.Y.Z.exe` in their respective ZIP files. Confirm Apple Silicon and Windows x64, version, About's exact public `https://github.com/PengyuW007/arguslens/tree/<SHA>` URL, MPL text, NOTICE, third-party terms, trademark guidance and the packaged Electron and Chromium notices. The Mac uses ad hoc signing. These installers do not provide publisher identity. Do not approve an unknown or local source revision.
4. Hash the exact reviewed installers outside their ZIPs. Use `shasum -a 256 "ArgusLens-X.Y.Z-arm64.dmg"` on macOS and `(Get-FileHash -Algorithm SHA256 -LiteralPath "ArgusLens Setup X.Y.Z.exe").Hash.ToLowerInvariant()` in PowerShell. Retain the review record with the run IDs, SHA, tag and both hashes.
5. The repository owner must select **Actions → Stable desktop release → Run workflow** on **main**. Choose **publish**. Enter `tag` (including the lowercase v), `commit`, `mac_run`, `windows_run`, `mac_sha256` and `windows_sha256`. Confirm **reviewed** only after all checks and explicit publication approval. Review the protected environment request before allowing the write job.
6. Check the draft ID and final verification summary. The workflow publishes both files and `SHA256SUMS` together. To verify locally, download the three release assets to one directory and run `shasum -a 256 -c SHA256SUMS`, or compare both PowerShell SHA-256 values with that file. Compare against the retained review record as well.

## Verification and mobile handoff

The verification job makes anonymous requests to the exact [latest download links](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases). It checks the tag, public source, immutable latest release, versioned redirect, full byte counts and SHA-256 values, including the checksum file. A green packaging job, draft, publication message or skipped job is insufficient.

- `https://github.com/PengyuW007/arguslens/releases/latest/download/ArgusLens-macos-arm64.dmg`
- `https://github.com/PengyuW007/arguslens/releases/latest/download/ArgusLens-windows-x64.exe`

Give the mobile owner the successful verification run URL, **Anonymous downloads verified** summary, UTC timestamp, tag, commit, both URLs, sizes and hashes. Confirm the same release is still latest. Only then may the mobile owner separately enable both links once. Keep them disabled until that handoff. Subsequent stable releases reuse these names.

## Recovery

- **Before publication** — A missing, expired, duplicated, corrupt, wrong-version or unproven artifact stops promotion. Inspect both build runs. Wait for an existing build or obtain separate authorization for a fresh [installer dispatch](README.md#installer-builds) on the current main revision. Repeat review with the new IDs and hashes. If main advanced, review the pair for the new tip. Never mix commits or reuse an old recovery run without checkout evidence.
- **Partial draft or uncertain API response** — Inspect GitHub Releases, the reported draft ID and the exact tag before acting. The summary records the previous latest ID and tag when available. A lost publication response triggers a single read by draft ID. Only an intact, published and immutable result can proceed to anonymous verification. No automatic deletion, replacement or second publish occurs. If still unpublished and untagged, obtain approval to discard only the failed draft before a fresh dispatch. If a tag exists, preserve it and investigate. Use a new higher project version for a replacement. Never move or reuse the tag.
- **After publication** — GitHub may already serve the new latest version even if the last request timed out or anonymous checks failed. Stop the handoff. Check the release and tag, compare the retained hashes and allow for CDN propagation. The workflow retries after 15 and 45 seconds. For a fresh check, dispatch **verify** on main with the original tag, commit and two reviewed hashes. Leave the run IDs and approval empty. This also works after main advances and the Actions artifacts expire. Do not rerun a publication job.
- **Persistent failure** — Alert the operator. With separate authorization, restore the previous known-good stable release as latest through GitHub's release controls if available, then verify it against its retained record. If none exists, keep links disabled. If recovery requires replacement files, issue a reviewed higher version. Never silently alter published bytes. Coordinate any mobile mitigation separately.
