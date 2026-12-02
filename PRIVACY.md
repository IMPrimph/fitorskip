# FitOrSkip privacy policy

_Last updated: 2 December 2026_

FitOrSkip is a browser extension and an optional companion program. There is no FitOrSkip server, account, analytics or tracking.

## What the extension reads

- On `linkedin.com` pages you open, it reads the job cards and the open job's description to decide what to hide and, if you turn on the fit check, what to grade. It does not read messages, your profile, connections or any other site.
- It never clicks, applies, messages or changes anything on LinkedIn.

## What is stored, and where

- Your settings, the profile text you type, the companion pairing code, and fit-check results are stored in your browser (`chrome.storage.local`). They are never sent to FitOrSkip, because FitOrSkip has no servers.
- Uninstalling the extension deletes this data.

## What leaves your browser

- **Nothing, unless you turn on the AI fit check.**
- With the fit check on, when you press **Check fit** (or enable automatic checks), the extension sends the job's title, company, description, the "About the company" text and your profile text to the FitOrSkip companion running on your own computer at `http://127.0.0.1:47321`.
- The companion passes that text to the AI command-line tool you chose (Anthropic's Claude Code or OpenAI's Codex), which you installed and signed in to yourself. That processing happens under your own account and the provider's terms and privacy policy. FitOrSkip does not see or store it anywhere else.
- The companion keeps, in `~/.fitorskip/`: the pairing code, Claude session IDs used for grading, a log of graded job titles, and an optional `profile.md` you may create. Delete the folder to remove them.

## Selling and sharing

FitOrSkip does not sell, share or transfer user data to anyone, and does not use it for advertising, credit or lending decisions.

## Contact

Questions: open an issue at https://github.com/IMPrimph/fitorskip/issues
