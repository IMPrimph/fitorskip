# Chrome Web Store listing: FitOrSkip

## Basics
- **Name:** FitOrSkip
- **Summary (≤132 chars):** Hide LinkedIn jobs you've already viewed or applied to. Optional AI fit check with your own Claude Code or Codex.
- **Category:** Productivity (Workflow & planning)
- **Language:** English
- **Homepage / support:** https://github.com/IMPrimph/fitorskip
- **Privacy policy URL:** https://github.com/IMPrimph/fitorskip/blob/main/PRIVACY.md

## Description
Stop scrolling past jobs you've already seen.

LinkedIn's job lists keep showing jobs you've already opened or applied to. FitOrSkip quietly sweeps them away, so every scroll shows something new.

HIDE SEEN JOBS (works instantly)
• Hides jobs marked Viewed or Applied in LinkedIn job search and on the Jobs home page. Promoted jobs too, if you like.
• A small counter shows how many it swept, lets you peek at them, and jumps to the next page when a whole page is already seen.
• Jobs you open during your current visit stay put.

AI FIT CHECK (optional)
• Open a job and press "Fit or skip?". You get a 0–100 score and an Apply / Maybe / Skip verdict, plus a scorecard (stack, AI relevance, level, location & visa, domain, company, pay), dealbreakers, gaps, strengths and what to lead with in your application.
• It grades the full job description against the profile you write: your resume plus what it doesn't say (where you can work, pay, the roles you want).
• It runs on YOUR OWN Claude Code or Codex login, through a small open-source companion on your computer (npx fitorskip). No new subscription, no FitOrSkip account.

PRIVATE BY DESIGN
• No FitOrSkip servers, no analytics, no tracking.
• Settings, your profile and results stay in your browser.
• It never clicks, applies or messages on LinkedIn. It only reads the pages you open.

Open source (MIT): https://github.com/IMPrimph/fitorskip
FitOrSkip is not affiliated with LinkedIn, Anthropic or OpenAI.

## Single purpose
Declutter LinkedIn job searching: hide job postings the user has already seen and, optionally, show how well the open job fits the user's own profile.

## Permission justifications
- **storage:** saves the user's settings, the profile text they write, the companion pairing code and cached fit results locally.
- **Host permission https://www.linkedin.com/\*:** the content script reads job cards to hide ones marked Viewed/Applied and reads the open job's description for the optional fit check. It does not modify anything else or send data anywhere.
- **Optional host permission http://127.0.0.1:47321/\*:** requested only when the user turns on the AI fit check. It lets the extension talk to the open-source companion running on the user's own computer, which grades the job with the user's own Claude Code or Codex CLI. Never contacted otherwise.
- **Remote code:** none. All code ships in the package.

## Privacy practices (dashboard answers)
- Data collected: **Website content** (job descriptions on LinkedIn pages the user opens) and **Personal information the user types** (their profile), used only for the user-initiated fit check and only sent to the companion on the user's own computer (127.0.0.1).
- Not sold, not transferred to third parties by FitOrSkip, not used for unrelated purposes or creditworthiness.

## Assets
- Icon 128×128: extension/icons/icon128.png
- Screenshots 1280×800: store/screenshots/ (to be captured on real LinkedIn pages with personal details hidden)
- Small promo tile 440×280: store/promo-440x280.png
