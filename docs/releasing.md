# Releasing HamBench

This app ships as native installers attached to [GitHub Releases](https://github.com/springfield-ham-radio/ham-radio-ui/releases). Versions are set by [**release-please**](https://github.com/googleapis/release-please) from conventional commits. Do not edit version numbers by hand except through the automated release pull request.

## Versioning

`package.json` is the source of truth. [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json) reads that version via `"version": "../package.json"`. On each release, release-please also updates `src-tauri/Cargo.toml` and the `ham-radio` package version in `src-tauri/Cargo.lock` (see `release-please-config.json`).

| Commit on `main` | Bump |
| --- | --- |
| `fix:` | patch (`0.1.0` → `0.1.1`) |
| `feat:` | minor (`0.1.0` → `0.2.0`) |
| `feat!:` or `BREAKING CHANGE:` | major (`0.1.0` → `1.0.0`) |

Release tags use the format `vX.Y.Z`. Published releases are named `HamBench vX.Y.Z`.

## How to cut a release

1. Merge PRs with conventional commits into `main` (`feat:`, `fix:`, `chore:`, `ci:`, and so on).
2. After each push to `main`, once `build`, `rust-host`, and `rust-linux-aarch64` pass, CI runs **release-please**. It opens or updates a single standing **release PR** that collects unreleased changes: version bumps in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `.release-please-manifest.json`, and an updated `CHANGELOG.md`. CI then runs **collect-release-notes** to gather user-facing release notes onto that release PR (see [Release notes](#release-notes)).
3. When you are ready to ship, merge the release PR. That merge triggers release-please again, which creates a **draft** GitHub Release and the `vX.Y.Z` tag, then CI calls the **Release Tauri** workflow.
4. Release Tauri reads [`RELEASE_NOTES.md`](../RELEASE_NOTES.md) at the release tag and builds the GitHub release body and updater `notes` from that version's bullets. If the file exists but has no entry for the version, publish fails. Tags from before this file existed (for example `v3.33.0`) still use the static string `See the assets to download this version and install.` Release Tauri then builds installers for every platform, uploads them to the draft release, renames downloads, repairs `latest.json`, **publishes** the release (title `HamBench vX.Y.Z` and the same bullet text as the body), and finally points `releases/latest` at the newest stable version.

Ordinary feature and fix merges do **not** create tags or installer builds. Only merging the release PR does.

While the release is still a draft, `releases/latest/download/latest.json` continues to point at the previous published release, so in-app updaters never see a release without complete assets.

You can rebuild installers for an existing tag from the Actions UI (**Release Tauri** → Run workflow → enter the tag). Manual rebuilds upload to the existing release; the publish step is a no-op when the release is already published.

### When a platform build fails

If any matrix job in **publish-tauri** fails, the release stays a **draft** (the publish step does not run). Fix the failure, then re-run the failed jobs in the CI workflow, or run **Release Tauri** manually with the same tag. Once all platforms succeed, rename and repair run, the release is published, and `releases/latest` is updated.

## Release notes

User-facing release notes are gathered from pull requests, written into [`RELEASE_NOTES.md`](../RELEASE_NOTES.md) at the repo root, and checked before a release ships. The design is recorded in [ADR 0016: User-facing release notes](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0016-user-facing-release-notes.md) on the docs site.

### Writing a release note

Every pull request uses the template's `## Release note` section. Write one or two plain sentences a radio operator can understand: what they can do now, or what changed on screen. Leave the section empty or write `none` for chore, CI, test, refactor, and dependency work. Keep it plain text of at most 400 characters: no line may start with `#`, `>`, `-`, `*`, `+` or a list number followed by a space (`1. `, `10. `, `1) `), and the note must not contain HTML tags, images or links (`![`, `](`), or ```` ``` ```` code fences. Underscores, asterisks, parentheses, single backticks and values such as `3.5 kHz` are fine. Coder agents draft the note; Bryan can edit it before merge.

The heading matches in any case. HTML comments are removed first, so the template's comment is ignored. The section ends at the next markdown heading, a line that is only `---`, a line starting with `<!--` (an unclosed comment), or a line starting with `<div` or `<details` (such as the footer a Cursor agent appends). Any other HTML inside the section fails the check, so a note is never dropped without an error.

### `RELEASE_NOTES.md`

One markdown file, newest release first. Each version is `## X.Y.Z (YYYY-MM-DD)` with one plain-text bullet per note. An optional `(#123)` at the end of a bullet links back to the pull request. Every release has an entry. When nothing user-facing landed, the entry has exactly one bullet: `No user-visible changes in this release.` History starts with the first release after this process; older 3.x releases are not backfilled. The desktop app bundles this file at build time and lists it on the **What's new** page (header version badge, **Preferences → Updates**, and the app menu). Hand edits to older entries on `main` reach installed builds only in the next release that ships an updated bundle.

### What the collector does

On every push to `main`, after **release-please**, **collect-release-notes** looks for the open `release-please--` release PR, reads the version from the title, and confirms it matches `package.json` on that branch. It gathers `## Release note` sections from pull requests merged into `main` since the nearest stable `v*` tag on `main`, then upserts that version's entry on the release branch as the release GitHub App (`chore: collect release notes for X.Y.Z`). When the entry's bullets are unchanged, it does not commit; the heading date only changes in a commit that changes the bullets. If a pull request's note breaks the rules above, the job fails and names that pull request.

If the release branch still predates `RELEASE_NOTES.md` on `main`, the collector fails with `Release branch predates RELEASE_NOTES.md; re-run release-please after the next fix/feat merge` and writes nothing. It does not merge `main` into the release branch.

### Force-push and re-runs

release-please **force-pushes** its release branch whenever it updates the PR, which removes the collector's previous commit. The next **collect-release-notes** run rebuilds the pending entry from pull-request bodies and pushes again. To collect by hand, use Actions → **Collect release notes** → Run workflow (release PR number optional). The collector never force-pushes.

The `release-notes` check on the release PR may be red briefly after each release-please update until the collector push reruns CI.

### Where to edit

- **Pending release:** edit the merged pull request's body and re-run the collector. Do not hand-edit the release branch; those edits are overwritten.
- **Older releases:** open a normal pull request to `main`.

### The release PR check

`yarn release-notes:check` runs on every pull request. On the release PR it also passes `--require-version` from `package.json`, and fails when that version has no entry. Locally:

```sh
yarn release-notes:check
yarn release-notes:check --require-version 3.33.1
```

A separate **Release note lint** workflow (not a required check) validates the `## Release note` section of each pull request body when the pull request is opened, edited or updated.

### `CHANGELOG.md` vs `RELEASE_NOTES.md`

`CHANGELOG.md` is the developer log generated by release-please from conventional commits. Do not hand-edit it. Type internal work as `ci`, `build`, `chore`, `test`, or `refactor` (not `fix(ci)`) so it stays out of the developer changelog when possible.

## Downloadable artifacts

Unsigned builds (no Apple notarization or Windows Authenticode yet). After the platform builds upload, a follow-up job renames the installers so the platform is in the filename:

- **macOS (Apple Silicon):** `HamBench-X.Y.Z-macOS-Apple-Silicon.dmg`
- **macOS (Intel):** `HamBench-X.Y.Z-macOS-Intel.dmg`
- **Windows:** `HamBench-X.Y.Z-Windows-x64.exe` and `HamBench-X.Y.Z-Windows-x64.msi`
- **Linux (x64):** `HamBench-X.Y.Z-Linux-x64.deb`, `HamBench-X.Y.Z-Linux-x64.rpm`, and `HamBench-X.Y.Z-Linux-x64.AppImage`
- **Linux (ARM64):** `HamBench-X.Y.Z-Linux-arm64.deb`, `HamBench-X.Y.Z-Linux-arm64.rpm`, and `HamBench-X.Y.Z-Linux-arm64.AppImage` — 64-bit Raspberry Pi OS (Pi 3, 4, 5, and Zero 2 W)

The ARM64 job uses the `ubuntu-22.04-arm` runner, the same Ubuntu release as the x64 job, so the binary links glibc 2.35 and runs on Raspberry Pi OS Bookworm and later.

The Intel macOS build is a separate app, not a universal binary. It runs on the same `macos-latest` Apple Silicon runner as the Apple Silicon build and cross-compiles with `--target x86_64-apple-darwin`. The macOS SDK on that runner can link x86_64. `beforeBuildCommand` builds `ham-radio-sniffer` for `TAURI_ENV_TARGET_TRIPLE`, so the Intel bundle ships an x86_64 sniffer. The Linux ARM64 sniffer used for SSH installs is still the binary built on `ubuntu-22.04-arm`.

Updater payloads (`.app.tar.gz`, `.sig`, and `latest.json`) keep the names Tauri generated where those are the updater archive (macOS `.app.tar.gz`, Windows installers, and the Linux `.sig` sidecars). Apple Silicon updater archives are named `HamBench_X.Y.Z_aarch64.app.tar.gz`. Intel archives are `HamBench_X.Y.Z_x64.app.tar.gz`. `latest.json` records each platform (for example `darwin-aarch64`, `linux-x86_64-appimage`, and `windows-x86_64-msi`). A follow-up step rebuilds any missing keys from the uploaded installer payloads and matching `.sig` files when parallel jobs raced on `latest.json`, and fails the release job if a platform that uploaded still has no entry. Linux and Windows installer renames change only the human-facing download name; repair resolves the renamed asset using the Tauri-generated name implied by each `.sig` file. Rebuilding a tag uploads another copy under Tauri's original filename; the rename job removes the previous platform-named installer and renames the new upload onto that name.

Publishing a release from the GitHub UI does not start this workflow; rebuild that tag with **Release Tauri** → Run workflow.

## Bundled `ham-radio-sniffer`

Release Tauri checks out [ham-radio-sniffer](https://github.com/springfield-ham-radio/ham-radio-sniffer) twice: once to build the Linux ARM64 binary used for SSH installs, and once under `vendor/ham-radio-sniffer` for `beforeBuildCommand` / `bundle-sniffer-resources.ts`. Both checkouts use the same git ref.

The git ref is the workflow input **`sniffer_ref`** in [`.github/workflows/release-tauri.yml`](../.github/workflows/release-tauri.yml). Its default is tag **`v0.2.0`** on both `workflow_call` (CI after a release PR merge) and `workflow_dispatch` (manual rebuild). There is no separate env fallback; edit that default in both input blocks when you bump the pin.

**To bump the bundled sniffer for a HamBench release:**

1. Tag ham-radio-sniffer with a matching Cargo version (for example `v0.2.1` after bumping `version` in its `Cargo.toml`).
2. Update the default `sniffer_ref` value in both `workflow_call` and `workflow_dispatch` inputs in `release-tauri.yml`.
3. If HamBench depends on new sniffer APIs, update the minimum version constants in [`app/utils/sniffer-version.ts`](../app/utils/sniffer-version.ts) and user-facing copy in [`docs/sniffer.md`](./sniffer.md).

Local `yarn tauri:build` uses whichever `ham-radio-sniffer` checkout `bundle-sniffer-resources.ts` finds beside the UI repo (`../ham-radio-sniffer`, `vendor/ham-radio-sniffer`, or `../../utils/ham-radio-sniffer`). Check out the same tag there when testing against a pinned release sniffer.

macOS Gatekeeper and Windows SmartScreen will warn. Current macOS often reports an unsigned Safari download as **“HamBench” is damaged and can’t be opened**. That is quarantine on `HamBench.app`, not a corrupt file. Users should not move it to the Trash. After dragging HamBench to Applications, clear the quarantine, then open it:

```sh
xattr -dr com.apple.quarantine /Applications/HamBench.app
open /Applications/HamBench.app
```

Right-click → Open often does not dismiss this dialog. On Windows, choose **More info** → **Run anyway**. User-facing copy also lives in the [README](../README.md#installing) and the [HamBench install guide](https://springfield-ham-radio.github.io/ham-radio-docs/guide/getting-started).

## Auto-update

Packaged builds use the [Tauri updater](https://v2.tauri.app/plugin/updater/). They fetch [`latest.json`](https://github.com/springfield-ham-radio/ham-radio-ui/releases/latest/download/latest.json) from GitHub Releases, verify a minisign signature, download the matching installer, then ask the user to restart. The app does not relaunch by itself. The `notes` field in `latest.json` matches the GitHub release body: both come from the entry in `RELEASE_NOTES.md` for that version (or the pre-ADR static string when the file was not present at the tag).

`tauri-action` writes `latest.json` when `bundle.createUpdaterArtifacts` is true and the signing key is present. Artifacts are signed with a private key that must never be committed.

The Release Tauri job runs [`scripts/prepare-updater-signing.ts`](../scripts/prepare-updater-signing.ts) first. That script accepts the private key as the raw minisign file, the same file with literal `\n` escapes, or base64 of the whole file. It then sets `TAURI_SIGNING_PRIVATE_KEY` to base64 of that file, which is the encoding `tauri build` decodes. Passing the raw minisign text or a file path fails with `Invalid symbol 32, offset 9`. If the secret is missing or not a minisign key, the job disables `createUpdaterArtifacts` and still uploads installers. In-app updates stay off until the secret is a valid matching key.

### GitHub Actions secrets

Add these as **repository** secrets (Settings → Secrets and variables → Actions), not environment secrets. Environment secrets are not visible to this workflow.

| Secret | Value |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | Entire contents of `~/.tauri/ham-radio-ui.key`. `tauri signer generate` usually writes this as one base64 line; paste that line. You will not see `untrusted comment:` in the file; it appears only after decoding. Raw minisign text also works. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Key password. Omit this secret, or leave it empty, when the key has none. |

Generate a key pair with `yarn tauri signer generate -w ~/.tauri/ham-radio-ui.key`. Put only the public key in [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json) `plugins.updater.pubkey`. Keep the private key in a password manager and in the GitHub secret.

Confirm a generated key decodes to a minisign/rsign secret key:

```
python3 -c "import base64, pathlib; print(base64.b64decode(pathlib.Path.home().joinpath('.tauri/ham-radio-ui.key').read_text().strip()).decode().splitlines()[0])"
```

That should print `untrusted comment: rsign encrypted secret key` or `untrusted comment: minisign encrypted secret key`. If the file already starts with `untrusted comment:`, it is already decoded; paste it as-is.

Local `yarn tauri:build` also needs the key:

```
export TAURI_SIGNING_PRIVATE_KEY_PATH="$HOME/.tauri/ham-radio-ui.key"
```

Users on a build from before updater support was added must install one updater-enabled release by hand. Later versions then update themselves.

## Adding code signing later

Store Apple and/or Windows signing credentials as GitHub Actions secrets, then pass them into the Tauri build steps in [`.github/workflows/release-tauri.yml`](../.github/workflows/release-tauri.yml). See the [Tauri signing docs](https://v2.tauri.app/distribute/) for certificate and notarization setup.
