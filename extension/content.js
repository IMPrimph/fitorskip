// FitOrSkip LinkedIn script. Hides job cards LinkedIn marks Viewed/Applied/Promoted, and tells the side panel
// what it hid and which job is open.
(() => {
  // An extension update re-injects this script while the old copy is still running: stop the old one first.
  window.__fitOrSkipStop?.();
  document.getElementById('fos-pill-host')?.remove();

  let settings = { ...FOS_DEFAULT_SETTINGS };
  let showHidden = false;
  let markedRows = new Set();

  // ---------- Job cards ----------

  // New UI (/jobs/search-results/): cards carry componentkey="job-card-component-ref-<id>" inside [data-testid="lazy-column"].
  // Old UI (/jobs/search/, /jobs/collections/): <li data-occludable-job-id="<id>">.
  function findJobCards() {
    const cardsByRow = new Map();
    for (const card of document.querySelectorAll('[componentkey^="job-card-component-ref-"]')) {
      const jobId = card.getAttribute('componentkey').slice('job-card-component-ref-'.length);
      if (card.parentElement.closest(`[componentkey="job-card-component-ref-${CSS.escape(jobId)}"]`)) continue;
      const row = listRowFor(card);
      if (!cardsByRow.has(row)) cardsByRow.set(row, { jobId, row });
    }
    for (const row of document.querySelectorAll('li[data-occludable-job-id]')) {
      const jobId = row.getAttribute('data-occludable-job-id');
      if (!cardsByRow.has(row)) cardsByRow.set(row, { jobId, row });
    }
    const knownRows = [...cardsByRow.keys()];
    // On Jobs Home the title can be the only link, with the status in a sibling of that link.
    for (const link of document.querySelectorAll(jobLinkSelector)) {
      const jobId = jobIdFromLink(link);
      if (!jobId || knownRows.some((row) => row.contains(link))) continue;
      const row = linkedJobRow(link, jobId);
      if (row && !cardsByRow.has(row)) cardsByRow.set(row, { jobId, row });
    }
    return cardsByRow.values();
  }

  const jobLinkSelector = 'a[href*="currentJobId="], a[href*="/jobs/view/"]';

  function jobIdFromLink(link) {
    try {
      const url = new URL(link.href);
      if (url.origin !== location.origin || !url.pathname.startsWith('/jobs/')) return null;
      const id = url.searchParams.get('currentJobId') || url.pathname.match(/\/jobs\/view\/(\d+)/)?.[1];
      return /^\d+$/.test(id) ? id : null;
    } catch { return null; }
  }

  function linkedJobRow(link, jobId) {
    let row = null;
    for (let node = link; node && !node.matches('main, section, ul, ol, header, footer, nav, aside, [role="list"], body'); node = node.parentElement) {
      if (node.querySelector('h1, h2, form, [data-testid="lazy-column"]')) break;
      if ([...node.querySelectorAll(jobLinkSelector)].some((other) => {
        const id = jobIdFromLink(other);
        return id && id !== jobId;
      })) break;
      const dismiss = node.querySelector('button[aria-label^="Dismiss" i], button[aria-label^="Hide job" i]');
      if (node.matches('li, article, [role="listitem"]') || dismiss) return node;
      if (!row && cardStates(node).size) row = node;
    }
    return row;
  }

  function listRowFor(card) {
    let node = card;
    for (let depth = 0; depth < 8 && node.parentElement; depth++) {
      if (node.parentElement.getAttribute('data-testid') === 'lazy-column') return node;
      node = node.parentElement;
    }
    return card;
  }

  function cardStates(card) {
    const states = new Set();
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let textNode = walker.nextNode(); textNode; textNode = walker.nextNode()) {
      for (const part of textNode.textContent.split(/[·•]/)) {
        const text = part.trim();
        if (text === 'Viewed') states.add('viewed');
        else if (/^Applied(?:$|\s+(?:(?:on|at|today|yesterday)\b|\d))/i.test(text)) states.add('applied');
        else if (text === 'Promoted') states.add('promoted');
      }
    }
    return states;
  }

  // Why a job is hidden, or null. The order puts the reason the user is most likely to recognise first,
  // so each hidden job is counted once.
  function hideReason(states, fields) {
    if (settings.hideApplied && states.has('applied')) return 'applied';
    if (settings.hideViewed && states.has('viewed')) return 'viewed';
    if (fields.company && fosFilters.containsWords(fields.company, fosFilters.parseList(settings.hideCompanies))) return 'company';
    if (fields.title && fosFilters.containsWords(fields.title, fosFilters.parseList(settings.hideTitles))) return 'title';
    if (!fosFilters.locationAllowed(fields.location, settings)) return 'location';
    if (settings.hidePromoted && states.has('promoted')) return 'promoted';
    return null;
  }

  let stats = { hidden: 0, viewed: 0, applied: 0, promoted: 0, location: 0, company: 0, title: 0, visible: 0 };
  function applyHiding() {
    const next = { hidden: 0, viewed: 0, applied: 0, promoted: 0, location: 0, company: 0, title: 0, visible: 0 };
    const currentRows = new Set();
    const jobs = new Map();
    for (const { jobId, row } of findJobCards()) {
      if (!jobs.has(jobId)) jobs.set(jobId, { rows: [], states: new Set(), fields: {} });
      const job = jobs.get(jobId);
      job.rows.push(row);
      for (const state of cardStates(row)) job.states.add(state);
      if (!job.fields.title) job.fields = fosFilters.cardFields(row);
    }
    for (const { rows, states, fields } of jobs.values()) {
      const reason = hideReason(states, fields);
      for (const row of rows) {
        row.classList.toggle('fos-hidden', Boolean(reason) && !showHidden);
        row.classList.toggle('fos-dimmed', Boolean(reason) && showHidden);
        if (reason) currentRows.add(row);
      }
      if (!reason) { next.visible++; continue; }
      next.hidden++;
      next[reason]++;
    }
    for (const row of markedRows) {
      if (!currentRows.has(row)) row.classList.remove('fos-hidden', 'fos-dimmed');
    }
    markedRows = currentRows;
    stats = next;
    updatePill(next.hidden, next.visible);
  }

  // ---------- Hidden-jobs pill (shadow DOM so LinkedIn's CSS can't touch it) ----------

  const pillCss = `
    :host { all: initial; }
    .pill { display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 8px; border-radius: 999px; background: #fff; color: #111827;
      border: 1px solid rgba(17,24,39,.08); font: 500 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; box-shadow: 0 10px 24px -10px rgba(17,24,39,.35); }
    .badge { width: 28px; height: 28px; border-radius: 50%; background: #f1f3f5; color: #343b46; display: grid; place-items: center; }
    .badge svg { display: block; }
    .count { font-weight: 700; font-variant-numeric: tabular-nums; }
    button { all: unset; cursor: pointer; height: 28px; display: inline-flex; align-items: center; padding: 0 12px; border-radius: 999px; background: #f1f3f5; color: #111827; font-weight: 600; font-size: 13px; }
    button:hover { background: #e6e8ec; }
    button:focus-visible { outline: 2px solid #1971c2; outline-offset: 2px; }
    button.next { background: #1f2430; color: #fff; }
    button.next:hover { background: #353c48; }
    .short { display: none; }
    @media (max-width: 719px) { .long { display: none; } .short { display: inline; } }`;

  function pillHtml({ hiddenCount, visibleCount, showHidden, hasNext, onlySeen }) {
    const allSeen = visibleCount === 0 && hiddenCount > 0;
    const long = allSeen ? `All <span class="count">${hiddenCount}</span> here are hidden`
      : `Hid <span class="count">${hiddenCount}</span> job${hiddenCount === 1 ? '' : 's'}${onlySeen ? " you've seen" : ''}`;
    // Narrow windows: short label, so the pill and the "Fit or skip?" button fit on one row.
    const label = `<span class="long">${long}</span><span class="short"><span class="count">${hiddenCount}</span> hidden</span>`;
    return `<style>${pillCss}</style><div class="pill" role="status"><span class="badge" aria-hidden="true">${fosIcon('eyeOff', 16, 2)}</span><span>${label}</span>
      ${hiddenCount ? `<button data-action="peek">${showHidden ? 'Hide again' : 'Peek'}</button>` : ''}
      ${allSeen && hasNext ? '<button class="next" data-action="next">Next page</button>' : ''}</div>`;
  }

  let pillHost;
  let pillRoot;
  function updatePill(hiddenCount, visibleCount) {
    const onJobs = onJobsPage();
    if (!pillHost) {
      pillHost = document.createElement('div');
      pillHost.id = 'fos-pill-host';
      pillHost.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483646';
      pillRoot = pillHost.attachShadow({ mode: 'open' });
      pillRoot.addEventListener('click', (clickEvent) => {
        const action = clickEvent.target.closest('[data-action]')?.dataset.action;
        if (action === 'peek') { showHidden = !showHidden; applyHiding(); }
        if (action === 'next') nextPageButton()?.click();
      });
      document.body.appendChild(pillHost);
    }
    pillHost.style.display = onJobs && hiddenCount > 0 ? 'block' : 'none';
    const width = window.innerWidth;
    pillHost.style.bottom = width >= 480 && width < 720 ? '72px' : '16px';
    const onlySeen = stats.hidden === stats.viewed + stats.applied;
    const signature = `${hiddenCount}|${visibleCount}|${showHidden}|${onlySeen}|${Boolean(nextPageButton())}`;
    if (pillHost.dataset.signature === signature) return; // avoid re-rendering on every DOM mutation
    pillHost.dataset.signature = signature;
    pillRoot.innerHTML = pillHtml({ hiddenCount, visibleCount, showHidden, hasNext: Boolean(nextPageButton()), onlySeen });
  }

  function nextPageButton() {
    return document.querySelector('[data-testid="pagination-controls-next-button-visible"], button[aria-label="View next page"]');
  }

  // ---------- Current job + description ----------

  function currentJobId() {
    if (!onJobsPage()) return null;
    const id = new URLSearchParams(location.search).get('currentJobId') || location.pathname.match(/\/jobs\/view\/(\d+)/)?.[1];
    return /^\d+$/.test(id) ? id : null;
  }

  function onJobsPage() {
    return /^\/jobs(?:\/|$)/.test(location.pathname);
  }

  function sectionForHeading(headingPattern) {
    const heading = [...document.querySelectorAll('h2, h3')].find((element) => headingPattern.test(element.textContent.trim()));
    if (!heading) return null;
    const section = heading.closest('[componentkey]') || heading.parentElement?.parentElement;
    return { section, text: (section?.innerText || '').replace(heading.textContent, '').trim() };
  }

  // The open job's top card: "Bengaluru, Karnataka, India · 1 week ago · 100 applicants", then chips such as
  // "4M INR/yr - 6M INR/yr", "On-site" and "Full-time". Pay and work mode usually appear only here.
  // Only the block holding the job's Apply/Save buttons counts, so a description line like "Experience · 3-5 years"
  // is never read as the top card. Stops at the first match (the top card sits above the description).
  function topCard() {
    for (const line of document.querySelectorAll('p')) {
      if (line.textContent.length >= 300 || line.closest('[componentkey^="job-card-component-ref-"]')) continue;
      if (!/ · .*\b(?:ago|minutes?|hours?|days?|weeks?|months?|years?)\b/.test(line.textContent)) continue;
      const chips = [...(line.parentElement?.parentElement?.querySelectorAll('span') || [])]
        .filter((span) => !span.children.length).map((span) => span.textContent.trim());
      if (!chips.some((chip) => /^(?:Apply|Easy Apply|Save|Saved)$/.test(chip))) continue;
      const [location = null, postedAgo = null, applicants = null] = line.textContent.split('·').map((part) => part.trim()).filter(Boolean);
      return {
        location, postedAgo, applicants,
        workplaceType: chips.find((chip) => /^(?:On-site|Hybrid|Remote)$/.test(chip)) || null,
        employmentType: chips.find((chip) => /^(?:Full-time|Part-time|Contract|Temporary|Internship|Volunteer)$/.test(chip)) || null,
        salary: chips.find((chip) => /\/(?:yr|mo|hr|wk|day)\b/.test(chip)) || null,
      };
    }
    return null;
  }

  let lastPane = null;
  function openJob() {
    const jobId = currentJobId();
    if (!jobId) return null;
    const details = document.querySelector('#job-details, .jobs-description__content');
    const descriptionSection = details?.innerText.trim() ? { section: details, text: details.innerText.trim() } : sectionForHeading(/^About the job$/i);
    let description = descriptionSection?.text || '';
    const section = descriptionSection?.section;
    // LinkedIn can change the URL before replacing the old job's detail pane.
    if (lastPane && jobId !== lastPane.jobId && section === lastPane.section && description === lastPane.description) description = '';
    if (description.length >= 200) lastPane = { jobId, section, description };
    const titleParts = document.title.replace(/^\(\d+\)\s*/, '').split(' | ');
    const card = document.querySelector(`[componentkey="job-card-component-ref-${jobId}"], li[data-occludable-job-id="${jobId}"]`);
    const cardTitle = card?.querySelector('a[href*="/jobs/view/"], strong, h3, h4')?.textContent.trim();
    const cardLines = (card?.innerText || '').split('\n').map((line) => line.trim()).filter(Boolean);
    return {
      id: jobId,
      url: `https://www.linkedin.com/jobs/view/${jobId}/`,
      title: cardTitle || (titleParts.length >= 3 ? titleParts[0] : (cardLines[1] || cardLines[0] || '')),
      company: card?.querySelector('.job-card-container__primary-description, .artdeco-entity-lockup__subtitle')?.textContent.trim()
        || (titleParts.length >= 3 && (!cardTitle || titleParts[0] === cardTitle) ? titleParts[1] : (cardLines[2] || '')),
      description,
      aboutCompany: description ? (sectionForHeading(/^About the company$/i)?.text || '').slice(0, 3000) : '',
      topCard: description ? topCard() : null,
    };
  }

  // ---------- Wiring ----------

  let scheduled = false;
  let observer;
  let timer;
  let stopped = false;
  let lastSignature = '';
  function stop() {
    stopped = true;
    observer?.disconnect();
    clearInterval(timer);
    pillHost?.remove();
    for (const row of markedRows) row.classList.remove('fos-hidden', 'fos-dimmed');
    window.__fosFitCard?.stop();
    if (chrome.runtime?.id) chrome.runtime.onMessage.removeListener(onMessage);
  }
  window.__fitOrSkipStop = stop;

  function tick() {
    scheduled = false;
    if (stopped) return;
    if (!chrome.runtime?.id) return stop(); // orphaned after an update; the new copy takes over
    if (!onJobsPage()) { if (pillHost) pillHost.style.display = 'none'; window.__fosFitCard?.update(null); return; }
    applyHiding();
    const job = openJob();
    window.__fosFitCard?.update(job?.id ?? null);
    // Tell an open side panel when counts or the open job change, instead of it polling.
    const signature = JSON.stringify([stats, job]);
    if (signature !== lastSignature) {
      lastSignature = signature;
      chrome.runtime.sendMessage({ type: 'fos:statusChanged' }).catch(() => {}); // no panel open is fine
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(tick, 250);
  }

  // fitcard.js (the floating "Fit or skip?" button) reads the open job through this.
  window.__fosPage = { openJob, settings: () => settings };

  // Locations and companies on this page, offered as suggestions in the side panel's filters.
  function pageOptions() {
    const fields = [...findJobCards()].map(({ row }) => fosFilters.cardFields(row));
    const unique = (values) => [...new Set(values.filter(Boolean))].sort((first, second) => first.localeCompare(second));
    return {
      locations: unique(fields.map((field) => field.location?.replace(/\s*\((?:On-site|Hybrid|Remote)\)\s*$/i, ''))),
      companies: unique(fields.map((field) => field.company)),
    };
  }

  // The side panel asks what was hidden and which job is open in this tab.
  function onMessage(message, sender, sendResponse) {
    if (sender.id !== chrome.runtime.id) return false;
    if (message?.type === 'fos:status') {
      const onJobs = onJobsPage();
      const job = onJobs ? openJob() : null;
      sendResponse({ onJobs, stats, job, jobStatus: !job ? 'none' : job.description.length >= 200 ? 'ready' : 'loading', pageOptions: onJobs ? pageOptions() : null });
    }
    if (message?.type === 'fos:settings') {
      settings = { ...FOS_DEFAULT_SETTINGS, ...message.settings };
      tick();
    }
    return false;
  }
  chrome.runtime.onMessage.addListener(onMessage);

  // Extension storage is locked to trusted contexts (API keys live there), so settings come from the service worker.
  chrome.runtime.sendMessage({ type: 'contentSettings' }).catch(() => null).then((reply) => {
    if (stopped) return;
    if (reply?.ok) settings = { ...FOS_DEFAULT_SETTINGS, ...reply.result };
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    timer = setInterval(schedule, 1000); // catches SPA URL changes that don't mutate the DOM
    tick();
  });

})();
