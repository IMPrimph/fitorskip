# FitOrSkip

**Stop scrolling past LinkedIn jobs you've already seen. Know if a job fits before you apply.**

FitOrSkip is a Chrome extension with two parts:

1. **Hide seen jobs (works out of the box).** On LinkedIn Jobs, cards marked *Viewed* or *Applied* (and optionally *Promoted*) disappear from search results and the Jobs home page. A small pill shows how many were hidden, lets you peek at them, and jumps to the next page when a whole page is already seen. Jobs you open during the current visit stay visible.
2. **AI fit check (optional).** Open a job, press **Check fit**, and get a 0–100 score, an *apply / maybe / skip* verdict, per-category bars (stack, AI relevance, level, location & visa, domain, company, pay), dealbreakers, gaps, strengths and what to lead with. It runs on **your own Claude Code or Codex login** through a small companion program on your computer, like any agentic dev tool that uses your existing subscription.

There is no FitOrSkip server and no account. The extension only reads pages you open, never clicks, applies or messages on your behalf, and collects nothing.

## Install

- **Chrome Web Store:** _link coming after review_
- **From source:** `chrome://extensions` → enable **Developer mode** → **Load unpacked** → choose the `extension/` folder.

## Turn on the fit check (optional)

Requirements: Node.js 18+, and the [Claude Code](https://docs.claude.com/en/docs/claude-code) CLI (`claude`) or the [Codex CLI](https://github.com/openai/codex) (`codex`), signed in.

1. Start the companion: `npx fitorskip`. It prints a pairing code.
   macOS auto-start at login: `npm i -g fitorskip && fitorskip install-service`.
2. Click the FitOrSkip icon → tick **Check how well a job fits my profile** (Chrome asks for permission to reach `127.0.0.1:47321`, the companion).
3. Paste the pairing code, pick **Claude Code** or **Codex** (and a model if you like), and paste your profile: resume text plus what it doesn't say (location and work authorization, years, pay, the roles and companies you want, what you're weak at).
4. **Save & test connection**, then open any job and press **Check fit**.

Each check uses your own Claude/Codex usage. Results are cached per job for 14 days and refreshed automatically when you change provider, model or profile.

### How grading works

- **Claude Code:** the companion creates one grounded session that reads the rubric and your profile once; every job is graded in a throwaway fork of that session (`claude -p --resume <base> --fork-session --json-schema …`), with no tools, MCP servers or settings loaded. Jobs never pile up in one conversation.
- **Codex:** each job is one ephemeral, read-only run (`codex exec --ephemeral --sandbox read-only --output-schema …`) with the rubric and your profile.
- The rubric lives in [`companion/src/grader.mjs`](companion/src/grader.mjs).

## Privacy

See [PRIVACY.md](PRIVACY.md). Short version: settings, your profile and cached results stay in your browser; job text and your profile go only to the companion on `127.0.0.1`, which passes them to the CLI you chose (Anthropic or OpenAI, under your own account and their terms).

## Repo layout

- `extension/`: Manifest V3 extension (no build step, no dependencies).
- `companion/`: the `fitorskip` npm package (Node, no dependencies). Binds `127.0.0.1` only, requires the pairing code, rejects requests from web pages, runs one check at a time.
- `store/`: Chrome Web Store listing text and image sources.

LinkedIn changes its markup often. If hiding stops working, open an issue with the page URL path (e.g. `/jobs/search-results/`).

FitOrSkip is an independent project and is not affiliated with or endorsed by LinkedIn, Anthropic or OpenAI.

## License

MIT
