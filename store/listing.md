# Chrome Web Store listing: FitOrSkip

## Basics
- **Name (from manifest):** FitOrSkip: Hide Seen Jobs, Check Job Fit
- **Summary (≤132 chars):** See only new LinkedIn jobs: hides the ones you've viewed or applied to. Then check if a job fits your résumé.
- **Category:** Productivity (Workflow & planning)
- **Language:** English
- **Homepage / support:** https://github.com/IMPrimph/fitorskip
- **Privacy policy URL:** https://github.com/IMPrimph/fitorskip/blob/main/PRIVACY.md

## Description
Stop scrolling past jobs you've already seen.

LinkedIn keeps showing jobs you've already opened or applied to, page after page. FitOrSkip hides them the moment you install it, so every scroll shows something new.

ONLY NEW JOBS (works right away, no setup)
• Hides jobs LinkedIn marks Viewed or Applied in job search and on the Jobs home page. You can hide Promoted jobs too.
• Only show jobs in the cities you choose. Other spellings (Bangalore, Bengaluru) and nearby areas (Greater Chennai Area) count, and remote jobs can stay.
• Hide companies and title words you never want to see. On any job, Hide company does it in one click, with Undo.
• A small counter shows how many it hid. Peek shows them again, and Next page skips ahead when a whole page is already seen.

IS THIS JOB WORTH APPLYING TO? (optional)
• Upload your résumé PDF and connect your own AI: an Anthropic or OpenAI API key, or Claude Code/Codex on your computer.
• Click the floating "Fit or skip?" button to check the open job.
• The card says Worth applying, Long shot or Skip, with the main reason, the job's location, work mode, pay and experience asked, and one requirement next to your experience.
• Open Full view for the complete result.
• Optional: add where you can work, your minimum pay and any deal-breakers. Jobs that break them get flagged.

PRIVATE BY DESIGN
• No FitOrSkip servers, accounts, analytics or tracking.
• Your résumé, keys and results stay in your browser. Emails and phone numbers are removed from your résumé before it's saved.
• A job and your résumé are sent only when you click Fit or skip?, and only to the AI provider you chose.
• It never clicks, applies or messages on LinkedIn.

Open source (MIT): https://github.com/IMPrimph/fitorskip
FitOrSkip is not affiliated with LinkedIn, Anthropic or OpenAI.

## Single purpose
Help job seekers go through LinkedIn job listings faster: hide postings they've already seen, and show whether a posting fits their résumé.

## Permission justifications
- **storage:** saves settings, the user's résumé text and optional preferences, their API key (if they use one) and cached check results, all locally.
- **sidePanel:** first-time setup (uploading the résumé, connecting an AI) and the full results view open in Chrome's side panel, from the toolbar icon or the "Full view" link on the page.
- **scripting:** used once at install to start hiding in LinkedIn tabs that were already open.
- **Host permission https://www.linkedin.com/\*:** the content script reads job cards to hide ones marked Viewed, Applied or Promoted, and reads the open job's description so the user can check it. It changes nothing else on the page and sends nothing anywhere by itself.
- **Optional host permissions** `https://api.anthropic.com/*`, `https://api.openai.com/*`, `http://127.0.0.1:47321/*`: requested only when the user connects that AI provider for fit checks. The last one is the open-source FitOrSkip Helper running on the user's own computer.
- **Remote code:** none. All code, including the bundled Anthropic SDK and pdf.js, ships in the package.

## Privacy practices (dashboard answers)
- **Data collected:**
  - Website content: job descriptions on LinkedIn pages the user opens.
  - Personal information: the résumé the user uploads, with emails and phone numbers removed.
- **Use:** only for the fit check the user starts. It is sent only to the AI provider the user connects (Anthropic, OpenAI, or the helper on their own computer).
- **Not:** sold, transferred to third parties by FitOrSkip, used for unrelated purposes, or used for creditworthiness.

## Assets
- Store icon 128×128: store/store-icon-128.png (96×96 artwork, 16px transparent padding)
- Screenshots 1280×800: store/screenshots/1-only-new-jobs.png, 2-fit-or-skip.png, 3-setup.png
- Small promo tile 440×280: store/promo-440x280.png
- Marquee promo tile 1400×560: store/marquee-1400x560.png

## Test instructions (for reviewers)
1. Sign in to LinkedIn and open Jobs → search any role (for example "software engineer"). Jobs LinkedIn labels "Viewed" or "Applied" are hidden; the counter at the bottom left shows how many. Click **Peek** to show them again.
2. Optional fit check: click the toolbar icon to open the side panel, upload any résumé PDF (or paste text), and connect an Anthropic or OpenAI API key you own. Then open any job and click **Fit or skip?** at the bottom right of the page.
No FitOrSkip account or server is involved; the fit check runs only on the reviewer's own AI key.
