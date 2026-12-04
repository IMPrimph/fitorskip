# FitOrSkip contributor instructions

Read [the release runbook](docs/RELEASING.md) before changing the extension version, packaging the helper, pushing a release tag, or submitting an update. It covers the commands, accounts, manual approvals, and verification for GitHub, npm, and the Chrome Web Store.

- The Chrome extension lives in `extension/`. The separately versioned npm helper lives in `companion/`.
- Work from the FitOrSkip checkout and inspect both the working tree and staging area. Existing promo and listing work may be in progress. Commit only the files for the requested change.
- Treat pushing source, publishing a GitHub release, publishing the npm helper, and submitting a Chrome Web Store update as separate actions. Verify each requested action before reporting its status.
- Keep pairing codes, npm credentials, AI keys, and résumés out of commits, screenshots, and shared logs.

## Frontend completion

For every meaningful UI change, run the extension and open the affected view in Chrome. Inspect it at desktop and mobile widths and capture screenshots. Review hierarchy, spacing, typography, density, alignment, interaction clarity, overflow, empty states, and responsiveness. Fix the issues together and verify the rendered result again. Describe the test environment when using a fixture or simulated provider.
