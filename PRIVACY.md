# FitOrSkip privacy policy

_Last updated: 3 December 2026_

FitOrSkip is a browser extension and an optional helper program. There is no FitOrSkip server, account, analytics or tracking.

## LinkedIn

FitOrSkip runs on `linkedin.com` pages from install. That's how it hides jobs you've already seen. On pages you open, it reads only:

- **Job cards**, to hide ones LinkedIn marks Viewed, Applied or Promoted.
- **The job you have open**, when you click **Fit or skip?** (or while the FitOrSkip panel is open, so the panel can show it).

It never clicks, applies, messages or changes anything else on LinkedIn, and it doesn't read messages, profiles or connections. Hiding happens entirely in your browser and sends nothing anywhere.

## What is stored, and where

Everything is stored in your browser's extension storage (`chrome.storage.local`). It isn't synced to other devices, and web pages, including LinkedIn, can't read it. The extension's own LinkedIn script can't read it either: it gets only the hide switches and filters. Stored items:

- **Your résumé text.** It is read from your PDF on your computer. Emails and phone numbers are removed before it's saved. The PDF file itself isn't kept.
- **Your optional preferences:** where you can work, minimum pay and deal-breakers.
- **Your hide filters:** the cities, company names and title words you enter under More filters. They're used only on the page and never sent anywhere.
- **Your AI connection:** the provider you chose, the model and, in helper mode, the pairing code.
- **API keys**, if you use an Anthropic or OpenAI key. Keys are sent only to that provider's API (`api.anthropic.com` or `api.openai.com`). They are stored unencrypted on your computer, like other extension data, so use a key just for FitOrSkip and give it a spending limit.
- **Check results**, kept for 14 days so the same job isn't checked twice.

**Settings → Delete my data** removes all of it, including your keys. Uninstalling the extension does the same.

## What leaves your browser

Only one thing leaves your browser: when you press **Check this job**, FitOrSkip sends your résumé text, your preferences and the job's title, company, top-card details (location, work mode, pay, job type, when it was posted and how many applied), description and "About the company" text. They go to the provider you chose, under your own account and its terms and privacy policy:

- **Anthropic API** (your key)
- **OpenAI API** (your key)
- **FitOrSkip Helper** on your own computer at `http://127.0.0.1:47321`. The helper passes the request to the Claude Code or Codex command-line tool you installed and signed in to.

FitOrSkip itself never receives it.

## The helper program

The helper accepts requests only from the extension and only with your pairing code. It keeps these files in `~/.fitorskip/`:

- the pairing code
- short-lived temporary files for Codex runs
- a log of when checks ran and which tool was used, with no job or profile text

Delete the folder to remove them.

## Selling and sharing

FitOrSkip does not sell, share or transfer user data to anyone, and does not use it for advertising, credit or lending decisions.

## Contact

Questions: open an issue at https://github.com/IMPrimph/fitorskip/issues
