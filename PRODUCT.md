# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Job seekers searching on LinkedIn in desktop Chrome. Design for the heavy daily job hunter first: someone going through dozens of postings a day who wants to scroll only new, relevant jobs and decide apply or skip in seconds. A first-time user must still get from install to working hiding (instant) and a working fit check (résumé plus AI connection) without help. The audience is global and any profession, not only engineers in India.

## Product Purpose

FitOrSkip removes the two biggest wastes in a LinkedIn job search:
1. Scrolling past jobs you've already seen or applied to, or that are in the wrong city or from companies you've ruled out.
2. Reading every description to find out whether you'd actually be considered.

It hides those jobs on the page, and on demand gives a one-call verdict on the open job (Worth applying / Long shot / Skip) grounded in quotes from the posting and the user's résumé.

Success criteria are undecided (user, 2026-12-21). The candidates are faster triage, trust in the verdict, and fast first setup. User behavior so far points to triage first: the hiding is used daily, and the fit check was used less.

## Positioning

- No FitOrSkip server and no account. Hiding runs entirely in the browser.
- The fit check runs on the user's own AI: an Anthropic or OpenAI key, or their local Claude Code or Codex CLI through the open-source FitOrSkip Helper. Nothing goes to FitOrSkip.
- Verdicts are evidence-checked. Quotes must exist in the posting or résumé, and pay is never compared across currencies.
- Competing extensions (Hide n' Seek, LinkedIn JobLens, Hide Applied Jobs LinkedIn, Enhancv tracker) hide promoted, applied or blocked-company jobs, or track applications. None filters by city with spelling-aware matching, and none gives a quoted fit verdict on the user's own AI.

## Operating Context

- Used inside LinkedIn Jobs (search results, Jobs home, job view pages) in desktop Chrome, alongside LinkedIn's own UI.
- Three surfaces:
  - **Side panel:** setup, filters, full results, settings. Chrome's side panel, about 320–500 px wide.
  - **On-page counter pill:** bottom-left on LinkedIn.
  - **On-page "Fit or skip?" launcher and result card:** bottom-right on LinkedIn.
- Sessions are long and repetitive. Users scroll result pages, open jobs one after another, and glance at the card per job.

## Capabilities and Constraints

- Chrome extension, Manifest V3.
  - Content scripts render on LinkedIn inside shadow DOM, so LinkedIn's CSS can't leak in.
  - The side panel is an extension page.
  - No remote code: all libraries are bundled in `extension/vendor/`.
  - Storage is `chrome.storage.local`, locked to trusted contexts. The page script only gets the hide switches and filters through the service worker.
- **Hiding:**
  - Hides jobs LinkedIn marks Viewed, Applied or Promoted.
  - **Only show jobs in**: a city allowlist that handles spelling variants and areas. Remote and state- or country-only locations stay visible.
  - **Hide companies** and **hide titles with** words.
  - **Peek** shows the hidden jobs again; **Next page** appears when a whole page is hidden. Counts are broken down by reason.
- **Fit check:**
  - Inputs: résumé (PDF upload or paste, with contacts stripped), optional preferences (where you can work, minimum pay, deal-breakers), and the job's top card (location, work mode, pay chip, job type).
  - Output:
    - The verdict: apply, long_shot or skip.
    - A headline and a reason.
    - A facts row: location, work mode, pay, experience asked.
    - Up to 3 matches and up to 3 gaps with severity, each with quotes.
    - An optional "unclear" line naming one unknown that could flip the verdict.
    - A next step, and a scam-signal concern.
  - Results are cached for 14 days.
- **AI connections:**
  - Anthropic API key (default `claude-sonnet-5-5`).
  - OpenAI API key (model picker).
  - Claude Code or Codex through the helper: a pairing code, `127.0.0.1:47321`.
- **Terminology:** Worth applying / Long shot / Skip; Peek; Full view; FitOrSkip Helper; pairing code.
- The UI is moving from vanilla JS to a bundled component library (React + Mantine was proposed; the choice is delegated to the designer). Flows may be restructured, but every current capability must survive.

## Brand Commitments

Nothing is fixed (user, 2026-12-21): the name, icon and identity are all open to redesign. The extension is published on the Chrome Web Store as "FitOrSkip: Hide Seen Jobs, Check Job Fit", so renaming has a listing cost.

**Visual direction (user's choice, 2026-12-21):** the category standard, executed at full craft. That means clean white surfaces, a coloured verdict badge, standard switches and tag inputs. No invented visual world, and no irony or quirk smuggled in. The quality bar (delegated to the designer) is Raycast, Linear and Stripe Dashboard: compact panels, crisp density and very clear status badges.

## Evidence on Hand

- Web Store listing copy: `store/listing.md`.
- Screenshots: `store/screenshots/`.
- Promo video sources: `store/source/`.
- Privacy policy: `PRIVACY.md`.
- 12 fictional fit cases with expected verdicts: `tests/fit-cases.json`. Sonnet and GPT-6-Luna both score 12/12.
- There are no user counts, reviews or testimonials: whether anyone besides the author uses it is unknown. Don't fabricate any.

## Product Principles

- Never hide a job the user would want: when unsure (markup changed, location unknown), show it.
- The user's data never leaves their browser except to the AI they chose, and only when they press check.
- Information, not homework: show what the posting says and doesn't say; don't ask users to contact recruiters.
- One glance per job: the on-page card must be readable in seconds, with details one click away.
- Never claim a skill or experience the résumé doesn't show.

## Accessibility & Inclusion

- Keyboard reachable, with visible focus.
- Status announced (`role="status"` / `alert`).
- Reduced motion respected.
- The verdict never relies on color alone: there's always a word, plus an icon.
- The fit check ignores protected traits.
