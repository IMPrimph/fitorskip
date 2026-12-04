# FitOrSkip

**See only new LinkedIn jobs. Know which ones are worth applying to.**

LinkedIn keeps showing jobs you've already opened or applied to, and for the rest you can't tell which are worth your time without reading every description. FitOrSkip fixes both.

1. **Only new jobs (works right away, no setup).** After you install it, LinkedIn jobs marked *Viewed* or *Applied* disappear from job search and the Jobs home page. You can hide *Promoted* jobs too.
   - A small counter on the page shows how many were hidden. **Peek** shows them again, and **Next page** skips ahead when a whole page is already seen.
2. **Is this job worth applying to? (optional).** Set up once in the side panel by clicking the toolbar icon: upload your résumé PDF and connect your AI. After that, every LinkedIn job page has a floating **Fit or skip?** button. It shows the answer in a small card on the page, with no panel needed. You get one of three answers:
   - **Worth applying**
   - **One thing to verify**
   - **Skip**

   The card gives the main reason and shows the job requirement alongside your experience. **Full view** opens the complete result in the side panel.
3. **Make checks smarter (optional).** Add where you can work, your minimum pay and any deal-breakers. Jobs that break them get flagged.

There is no FitOrSkip server and no account. Checks run on **your own AI account**.

## Connect AI

Open the side panel and go to **Settings**. Pick one:

- **Anthropic API key.** Default model `claude-sonnet-5-5`. Set a spending limit on the key.
- **OpenAI API key.** Pick any model your key can use.
- **Claude Code or Codex on this computer (advanced).**
  1. Run [`npx fitorskip`](https://www.npmjs.com/package/fitorskip) (Node 18+) in Terminal. Keep it open and paste the pairing code into FitOrSkip Settings.
  2. For automatic startup on macOS, stop the helper in Terminal with Ctrl+C. Run `npm install -g fitorskip` and then `fitorskip install-service`. Paste the pairing code the installer prints.

  Each check is one fresh run with no tools: `claude -p --tools ""` or `codex exec --ephemeral --sandbox read-only`.

A check sends one request. Results are cached for 14 days per job. Changing your résumé, preferences or connection invalidates them.

## How the check works

- **Prompt and output schema:** [`extension/lib/prompts.js`](extension/lib/prompts.js) and [`extension/lib/schemas.js`](extension/lib/schemas.js).
- **What the AI gets:** your résumé, with emails and phone numbers removed, plus your optional preferences.
- **Validation:** every result is checked locally before it's shown ([`extension/lib/validate.js`](extension/lib/validate.js)):
  - Each quote must appear word-for-word in the posting.
  - Résumé and preference quotes must appear in the information you provided.
  - **Skip** needs a quoted job requirement that conflicts with your profile or requires essential experience your résumé does not document.
  - **One thing to verify** is reserved for a specific unresolved point that could change the recommendation. Missing optional skills can still lead to **Worth applying**.

## Install

- **Chrome Web Store:** [Install FitOrSkip](https://chromewebstore.google.com/detail/ngndmccmagmojnadigaijofonkgobfdj)
- **From source:**
  1. Run `cd build && npm install && npm run build`. This bundles the Anthropic SDK and pdf.js into `extension/vendor/`.
  2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose `extension/`.

## Privacy

See [PRIVACY.md](PRIVACY.md). Your résumé, keys and results stay in this browser. A job and your résumé go only to the AI provider you chose, and only when you press **Check**.

## Repo layout

- `extension/`: Manifest V3 extension (LinkedIn content script, side panel, service worker).
- `companion/`: the `fitorskip` npm package (FitOrSkip Helper). It has no dependencies, binds to `127.0.0.1` only, requires the pairing code and rejects requests from web pages.
- `build/`: bundles the Anthropic SDK and pdf.js for the extension.
- `store/`: Chrome Web Store listing text and image sources.

For release commands, publishing, and helper troubleshooting, see the [release runbook](docs/RELEASING.md).

If hiding stops working because LinkedIn changed its markup, open an issue with the page's URL path (for example `/jobs/search-results/`).

FitOrSkip is an independent project and is not affiliated with or endorsed by LinkedIn, Anthropic or OpenAI.

## License

MIT
