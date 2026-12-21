# FitOrSkip release runbook

Run these commands from the root of the FitOrSkip checkout unless a step gives a different location. The release destinations are independent.

| Destination | Version and contents | Verification |
| --- | --- | --- |
| GitHub | Extension tag such as `v3.0.2`, source commit, extension ZIP, and helper TGZ when included | Published release links to the expected commit and shows the expected asset digests |
| npm | `fitorskip` from `companion/`, with its own version such as `2.0.1` | Public `latest` points to the new version and a fresh npm install gets it |
| Chrome Web Store | Extension ZIP from `extension/`, versioned by its manifest | Dashboard confirms submission, then separately shows when the version is published |

The [3.0.2 GitHub release](https://github.com/IMPrimph/fitorskip/releases/tag/v3.0.2) is an example of a combined release. It carries extension 3.0.2 and helper 2.0.1.

## 1. Inspect the checkout and choose versions

```sh
git status --short --branch
git diff --name-status
git diff --cached --name-status
git remote -v
git ls-remote --heads --tags origin
npm view fitorskip dist-tags --json --prefer-online
```

- The GitHub repository is `IMPrimph/fitorskip`. Use the existing `origin` remote and check that the release commit is based on the current remote `main`.
- For an extension release, bump [extension/manifest.json](../extension/manifest.json) above the versions shown on the Web Store **Package** tab. The GitHub tag for an extension or combined release is `v` followed by the extension version.
- For a helper release, keep the versions in [companion/package.json](../companion/package.json) and [companion/src/server.mjs](../companion/src/server.mjs) in sync. Check the existing versions on npm before choosing the next one.
- Review permissions, privacy copy, and store copy if the change affects them. [store/listing.md](../store/listing.md) tracks the published description and reviewer instructions. The developer dashboard is where changes to listing metadata take effect.

## 2. Validate the changes

Use Node 22 for repository checks. The helper supports Node 18 or later. If dependencies or the vendor bundle changed, rebuild and include the intended files under `extension/vendor/`. The side panel is React + Mantine source in `build/sidepanel/`. It's bundled into `extension/ui/` (committed, like `vendor/`), so rebuild it after any change there or to `extension/settings.js` or `extension/lib/prompts.js`.

```sh
# Only when the vendor bundle needs rebuilding (also rebuilds the side panel)
npm ci --prefix build
npm run build --prefix build

# Side panel only
npm run build:ui --prefix build

# Release checks
node --test tests/*.test.mjs
npm run build:ui --prefix build && git diff --exit-code extension/ui   # the committed bundle matches its source
node --check extension/background.js
node --check extension/filters.js
node --check extension/content.js
node --check extension/fitcard.js
node --check companion/bin/fitorskip.mjs
node --check companion/src/server.mjs
git diff --check
git diff --cached --check
```

When the fit prompt or schema changes, also run `node tests/eval-fit.mjs` (it uses your own Claude Code login) and confirm every case in `tests/fit-cases.json` gets its expected verdict.

For changes to the extension UI, load `extension/` unpacked in Chrome and exercise the affected route at desktop and mobile widths. Capture and inspect screenshots, fix any issues, and verify again. For helper changes, exercise the affected commands on macOS. For installer changes, check a first install or an unloaded service, a repeated install of an already loaded service, and the authenticated health endpoint. Confirm a pre-existing pairing code survives the reinstall. Use test data when checking the browser connection.

## 3. Commit, package, and push

Commit only the release files. Inspect the staged paths first. Use `git add -- <paths>` for new release files and `git commit --only -m "<message>" -- <paths>` to leave unrelated staged work in place. Verify the resulting commit with `git show --name-status HEAD`.

Build both packages from the release commit. Run the extension or helper packaging commands as applicable. Keep the variable assignments and the release commands in the same shell. With an extension-only release, omit the helper TGZ from the GitHub release.

```sh
release_commit=$(git rev-parse HEAD)
artifact_dir="$PWD/store/dist"
mkdir -p "$artifact_dir"

extension_version=$(git show "${release_commit}:extension/manifest.json" | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).version')
helper_version=$(git show "${release_commit}:companion/package.json" | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).version')
extension_zip="$artifact_dir/fitorskip-${extension_version}.zip"
helper_tgz="$artifact_dir/fitorskip-${helper_version}.tgz"
tag="v${extension_version}"

# Extension
git archive --format=zip --output="$extension_zip" "${release_commit}:extension"
unzip -tq "$extension_zip"
unzip -p "$extension_zip" manifest.json | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).version'
shasum -a 256 "$extension_zip"

# Helper
pack_dir=$(mktemp -d)
git archive "$release_commit" companion | tar -xf - -C "$pack_dir"
npm pack "$pack_dir/companion" --pack-destination "$artifact_dir"
tar -tzf "$helper_tgz"
node "$pack_dir/companion/bin/fitorskip.mjs" --help | sed -n '1p'
shasum -a 256 "$helper_tgz"
```

The ZIP must have `manifest.json` at its root. The TGZ should contain the helper CLI, its server and providers, package metadata, README, and license. Keep the generated archives under the ignored `store/dist/` folder.

After the package checks pass, push an extension or combined release from `main`.

```sh
git tag -a "$tag" -m "FitOrSkip ${extension_version}" "$release_commit"
git push --atomic origin main "refs/tags/$tag"
git ls-remote origin refs/heads/main "refs/tags/${tag}^{}"
```

Verify that remote `main` and the tag's commit match `release_commit`. If the push fails, inspect the remote before retrying. Let Git reject conflicts with existing tags or newer commits.

## 4. Publish the GitHub release

Save the release notes to a Markdown file and set `notes_file` to its path. With an authenticated account that has repository write access, use the existing pushed tag.

```sh
gh repo view IMPrimph/fitorskip --json viewerPermission
gh release create "$tag" "$extension_zip" "$helper_tgz" \
  --repo IMPrimph/fitorskip --verify-tag \
  --title "FitOrSkip ${extension_version}" --notes-file "$notes_file"
gh release view "$tag" --repo IMPrimph/fitorskip \
  --json tagName,isDraft,isPrerelease,url,assets
```

If the CLI account has read-only access but the push succeeded over SSH, publish from the signed-in repository owner’s browser. Open [New release](https://github.com/IMPrimph/fitorskip/releases/new), select the existing tag, enter the title and notes, attach the relevant archives, and publish. Use the release page or `gh release view` to verify the public assets. Compare the listed SHA-256 digests with the local archives.

## 5. Publish the helper to npm

Authenticate as a maintainer of the public `fitorskip` package. Check ownership with `npm owner ls fitorskip`. The 2.0.1 release used the `primphi` npm account. Use an interactive terminal. Login and publishing can each prompt for the maintainer’s security key. Have the maintainer complete those browser prompts. Use a temporary npm config when a standing CLI login is unavailable.

```sh
npm_auth_dir=$(mktemp -d)
npm_config_file="$npm_auth_dir/npmrc"
npm login --auth-type=web --userconfig "$npm_config_file" --registry https://registry.npmjs.org/
npm whoami --userconfig "$npm_config_file"
npm publish "$helper_tgz" --access public --userconfig "$npm_config_file"
```

After npm accepts the publish, wait for registry processing and cache propagation. The public metadata and the standard tarball URL can update at different times. A transient 404 after a successful publish can be a cached response. Check the public version and retry a fresh install after the cache expires.

```sh
npm view "fitorskip@$helper_version" version dist.integrity --json --prefer-online
npm view fitorskip dist-tags --json --prefer-online
verify_dir=$(mktemp -d)
npm pack fitorskip@latest --cache "$verify_dir/cache" --pack-destination "$verify_dir" --prefer-online
cmp "$verify_dir/fitorskip-${helper_version}.tgz" "$helper_tgz"
npm install --prefix "$verify_dir" --cache "$verify_dir/cache" --ignore-scripts --no-audit fitorskip@latest
"$verify_dir/node_modules/.bin/fitorskip" --help
npm logout --userconfig "$npm_config_file" --registry https://registry.npmjs.org/
```

Report the package as installable once the fresh install confirms the new version. [npm’s two-factor authentication guide](https://docs.npmjs.com/accessing-npm-using-2fa/)

## 6. Submit the extension to the Chrome Web Store

1. Open the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) with the publisher account. Select the existing [FitOrSkip listing](https://chromewebstore.google.com/detail/ngndmccmagmojnadigaijofonkgobfdj).
2. Check **Status** and **Package** for the published and pending versions. If the new release supersedes a pending update, confirm it includes the pending fixes. In **Store listing → More menu options → Cancel review**, return the pending update to draft so it can be replaced.
3. Open **Package → Upload new package**. Select the versioned extension ZIP and wait for processing. Verify the draft version on the **Package** tab.
4. If listing metadata changed, update **Store listing** and save the draft. Keep the existing permissions, privacy disclosures, visibility, and distribution settings aligned with the release.
5. Select **Submit for review**. For automatic publication, leave the option to publish after approval checked. Verify the submission confirmation and the pending review status.
6. Once Google approves the update, verify that the dashboard shows the new version as published and the public listing advertises it. Chrome updates Web Store installations automatically after publication. Unpacked installations require a reload.

Report a submitted version as **pending review** until the dashboard shows it as published. Enhanced Safe Browsing trust is separate from store review and may take a few months for a new publisher. [Chrome Web Store update guide](https://developer.chrome.com/docs/webstore/update) · [Chrome extension trust guidance](https://support.google.com/chrome/answer/2664769?hl=en)

## Helper commands and macOS troubleshooting

```sh
# Run in the foreground and keep the terminal open
npx fitorskip

# Retrieve the existing pairing code in a separate terminal when the helper is running
npx fitorskip code

# Install or upgrade the global helper and start it at login on macOS
npm install -g fitorskip@latest
fitorskip install-service
```

Stop a foreground helper with Ctrl+C before switching to automatic startup. Paste the code printed by the helper into **FitOrSkip Settings → Pairing code**, choose Claude Code or Codex, and save the connection. The helper comes up on `127.0.0.1:47321`. The extension expects that port. `fitorskip remove-service` removes the login service when requested.

For the generic `Bootstrap failed: 5` reported by helper 2.0.0 during reinstall, macOS logs showed `Operation already in progress`. The old installer tried to bootstrap while the previous LaunchAgent was still unloading. A fresh install with no previous service avoids that specific race. Upgrade to helper 2.0.1 or later and retry as the signed-in user. The patched installer retries a transient bootstrap failure and waits for the authenticated readiness response before declaring success.

```sh
launchctl print "gui/$(id -u)/dev.fitorskip.companion" | rg 'state =|program =|last exit code|pid ='
plutil -lint "$HOME/Library/LaunchAgents/dev.fitorskip.companion.plist"
lsof -nP -iTCP:47321 -sTCP:LISTEN
/usr/bin/log show --last 10m --style compact --predicate +  '(process == "launchd" OR process == "launchctl") AND (eventMessage CONTAINS[c] "fitorskip" OR eventMessage CONTAINS[c] "Operation already in progress")'
```

For a previously failed install with a valid plist, an unloaded service, and a free port, the normal user can start it again directly.

```sh
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/dev.fitorskip.companion.plist"
```

Inspect `~/.fitorskip/server.log` privately because it can contain a pairing code. Check health without printing that code.

```sh
node --input-type=module - <<'JS'
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const directory = process.env.FITORSKIP_HOME || join(homedir(), '.fitorskip');
const port = process.env.FITORSKIP_PORT || '47321';
const code = (await readFile(join(directory, 'pairing-code'), 'utf8')).trim();
const response = await fetch(`http://127.0.0.1:${port}/health`, {
  headers: { 'x-fitorskip-code': code },
  signal: AbortSignal.timeout(20_000),
});
console.log(response.status, await response.json());
if (!response.ok) process.exitCode = 1;
JS
```
