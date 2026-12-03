// FitOrSkip LinkedIn script. Hides job cards LinkedIn marks Viewed/Applied/Promoted, and tells the side panel
// what it hid and which job is open.
(() => {
  // An extension update re-injects this script while the old copy is still running: stop the old one first.
  window.__fitOrSkipStop?.();
  document.getElementById('fos-pill-host')?.remove();

  let settings = { ...FOS_DEFAULT_SETTINGS };
  let showHidden = false;
  const openedThisSession = new Set(); // jobs opened since page load stay visible even after LinkedIn marks them "Viewed"

  // ---------- Job cards ----------

  // New UI (/jobs/search-results/): cards carry componentkey="job-card-component-ref-<id>" inside [data-testid="lazy-column"].
  // Old UI (/jobs/search/, /jobs/collections/): <li data-occludable-job-id="<id>">.
  function findJobCards() {
    const cardsByJobId = new Map(); // the new UI nests two elements with the same componentkey; keep the outer one
    for (const card of document.querySelectorAll('[componentkey^="job-card-component-ref-"]')) {
      const jobId = card.getAttribute('componentkey').slice('job-card-component-ref-'.length);
      if (!cardsByJobId.has(jobId)) cardsByJobId.set(jobId, { jobId, card, row: listRowFor(card) });
    }
    for (const row of document.querySelectorAll('li[data-occludable-job-id]')) {
      const jobId = row.getAttribute('data-occludable-job-id');
      if (!cardsByJobId.has(jobId)) cardsByJobId.set(jobId, { jobId, card: row, row });
    }
    // Jobs home (/jobs/) and other modules: each card is a link carrying ?currentJobId=<id> or /jobs/view/<id>.
    for (const link of document.querySelectorAll('a[href*="currentJobId="], a[href*="/jobs/view/"]')) {
      const jobId = jobIdFromLink(link);
      if (!jobId || cardsByJobId.has(jobId) ) continue;
      if (textNodeCount(link) < 2) continue; // skip plain text links (textContent-based: innerText is empty once we hide the row)
      cardsByJobId.set(jobId, { jobId, card: link, row: wrapperRowFor(link) });
    }
    return [...cardsByJobId.values()];
  }

  function textNodeCount(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let count = 0;
    for (let textNode = walker.nextNode(); textNode && count < 2; textNode = walker.nextNode()) if (textNode.textContent.trim()) count++;
    return count;
  }

  function jobIdFromLink(link) {
    try {
      const url = new URL(link.href);
      return url.searchParams.get('currentJobId') || url.pathname.match(/\/jobs\/view\/(\d+)/)?.[1] || null;
    } catch { return null; }
  }

  // Climbs through single-child wrappers so hiding removes the whole list item, not just the link.
  function wrapperRowFor(element) {
    let node = element;
    for (let depth = 0; depth < 6 && node.parentElement && node.parentElement.children.length === 1; depth++) node = node.parentElement;
    return node;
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
      const text = textNode.textContent.trim();
      if (text === 'Viewed') states.add('viewed');
      else if (/^Applied\b/.test(text)) states.add('applied');
      else if (text === 'Promoted') states.add('promoted');
    }
    return states;
  }

  function shouldHide(jobId, states) {
    if (openedThisSession.has(jobId)) return false;
    return (settings.hideViewed && states.has('viewed'))
      || (settings.hideApplied && states.has('applied'))
      || (settings.hidePromoted && states.has('promoted'));
  }

  let stats = { hidden: 0, viewed: 0, applied: 0, promoted: 0, visible: 0 };
  function applyHiding() {
    const next = { hidden: 0, viewed: 0, applied: 0, promoted: 0, visible: 0 };
    for (const { jobId, card, row } of findJobCards()) {
      const states = cardStates(card);
      const hide = shouldHide(jobId, states);
      row.classList.toggle('fos-hidden', hide && !showHidden);
      card.classList.toggle('fos-dimmed', hide && showHidden);
      if (!hide) { next.visible++; continue; }
      next.hidden++;
      // Count each hidden job once, under the reason the user is most likely to recognise.
      if (settings.hideApplied && states.has('applied')) next.applied++;
      else if (settings.hideViewed && states.has('viewed')) next.viewed++;
      else next.promoted++;
    }
    stats = next;
    updatePill(next.hidden, next.visible);
  }

  // ---------- Hidden-jobs pill (shadow DOM so LinkedIn's CSS can't touch it) ----------

  const pillCss = `
    :host { all: initial; }
    .pill { display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 12px; border-radius: 999px; background: #12372a; color: #fff;
      font: 600 13px system-ui, -apple-system, sans-serif; box-shadow: 0 10px 24px -10px rgba(18,55,42,.6); }
    .badge { width: 26px; height: 26px; border-radius: 50%; background: #ff7a59; display: grid; place-items: center; }
    .count { font: 800 14px ui-rounded, 'SF Pro Rounded', system-ui; }
    button { all: unset; cursor: pointer; padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,.12); font-weight: 700; }
    button:hover { background: rgba(255,255,255,.22); }
    button:focus-visible { outline: 2px solid #ff7a59; }
    button.next { background: #ff7a59; color: #12372a; }
    .short { display: none; }
    @media (max-width: 719px) { .long { display: none; } .short { display: inline; } }`;

  function pillHtml({ hiddenCount, visibleCount, showHidden, hasNext }) {
    const allSeen = visibleCount === 0 && hiddenCount > 0;
    const long = allSeen ? `All <span class="count">${hiddenCount}</span> here are hidden`
      : `Hid <span class="count">${hiddenCount}</span> job${hiddenCount === 1 ? '' : 's'} you've ${settings.hidePromoted ? 'seen or that are promoted' : 'seen'}`;
    // Narrow windows: short label, so the pill and the "Fit or skip?" button fit on one row.
    const label = `<span class="long">${long}</span><span class="short"><span class="count">${hiddenCount}</span> hidden</span>`;
    return `<style>${pillCss}</style><div class="pill" role="status"><span class="badge" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#12372a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 20 20 4"/></svg></span><span>${label}</span>
      ${hiddenCount ? `<button data-action="peek">${showHidden ? 'Hide again' : 'Peek'}</button>` : ''}
      ${allSeen && hasNext ? '<button class="next" data-action="next">Next page</button>' : ''}</div>`;
  }

  let pillHost;
  let pillRoot;
  function updatePill(hiddenCount, visibleCount) {
    const onJobs = location.pathname.startsWith('/jobs');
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
    pillHost.style.bottom = window.innerWidth < 720 ? '72px' : '16px';
    const signature = `${hiddenCount}|${visibleCount}|${showHidden}|${Boolean(nextPageButton())}`;
    if (pillHost.dataset.signature === signature) return; // avoid re-rendering on every DOM mutation
    pillHost.dataset.signature = signature;
    pillRoot.innerHTML = pillHtml({ hiddenCount, visibleCount, showHidden, hasNext: Boolean(nextPageButton()) });
  }

  function nextPageButton() {
    return document.querySelector('[data-testid="pagination-controls-next-button-visible"], button[aria-label="View next page"]');
  }

  // ---------- Current job + description ----------

  function currentJobId() {
    return new URLSearchParams(location.search).get('currentJobId') || location.pathname.match(/\/jobs\/view\/(\d+)/)?.[1] || null;
  }

  function sectionTextAfterHeading(headingPattern) {
    const heading = [...document.querySelectorAll('h2, h3')].find((element) => headingPattern.test(element.textContent.trim()));
    if (!heading) return '';
    const section = heading.closest('[componentkey]') || heading.parentElement?.parentElement;
    return (section?.innerText || '').replace(heading.textContent, '').trim();
  }

  function extractJob(jobId) {
    const description = sectionTextAfterHeading(/^About the job$/i)
      || document.querySelector('#job-details, .jobs-description__content')?.innerText?.trim() || '';
    const titleParts = document.title.replace(/^\(\d+\)\s*/, '').split(' | ');
    const cardLines = (document.querySelector(`[componentkey="job-card-component-ref-${jobId}"]`)?.innerText || '').split('\n').map((line) => line.trim()).filter(Boolean);
    return {
      id: jobId,
      url: `https://www.linkedin.com/jobs/view/${jobId}/`,
      title: titleParts.length >= 3 ? titleParts[0] : (cardLines[1] || cardLines[0] || ''),
      company: titleParts.length >= 3 ? titleParts[1] : (cardLines[2] || ''),
      description,
      aboutCompany: sectionTextAfterHeading(/^About the company$/i).slice(0, 3000),
    };
  }

  // ---------- Wiring ----------

  let scheduled = false;
  let observer;
  let timer;
  let lastSignature = '';
  function stop() {
    observer?.disconnect();
    clearInterval(timer);
    pillHost?.remove();
    window.__fosFitCard?.stop();
  }
  window.__fitOrSkipStop = stop;

  function tick() {
    scheduled = false;
    if (!chrome.runtime?.id) return stop(); // orphaned after an update; the new copy takes over
    if (!location.pathname.startsWith('/jobs')) { if (pillHost) pillHost.style.display = 'none'; window.__fosFitCard?.update(null); return; }
    const jobId = currentJobId();
    if (jobId) openedThisSession.add(jobId);
    applyHiding();
    window.__fosFitCard?.update(jobId);
    // Tell an open side panel when counts or the open job change, instead of it polling.
    const hasDescription = [...document.querySelectorAll('h2, h3')].some((heading) => /^About the job$/i.test(heading.textContent.trim()));
    const signature = JSON.stringify([stats, jobId, hasDescription]);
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
  window.__fosPage = { currentJobId, extractJob, settings: () => settings };

  // The side panel asks what was hidden and which job is open in this tab.
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== 'fos:status' || sender.id !== chrome.runtime.id) return false;
    const onJobs = location.pathname.startsWith('/jobs');
    const jobId = onJobs ? currentJobId() : null;
    const job = jobId ? extractJob(jobId) : null;
    sendResponse({ onJobs, stats, job, jobStatus: !job ? 'none' : job.description.length >= 200 ? 'ready' : 'loading' });
    return false;
  });

  // Extension storage is locked to trusted contexts (API keys live there), so settings come from the service worker.
  chrome.runtime.sendMessage({ type: 'contentSettings' }).then((reply) => {
    if (reply?.ok) settings = { ...FOS_DEFAULT_SETTINGS, ...reply.result };
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    timer = setInterval(schedule, 1000); // catches SPA URL changes that don't mutate the DOM
    tick();
  });

  chrome.runtime.onMessage.addListener((message, sender) => {
    if (message?.type === 'fos:checked' && sender.id === chrome.runtime.id) return window.__fosFitCard?.refresh();
    if (message?.type !== 'fos:settings' || sender.id !== chrome.runtime.id) return;
    settings = { ...FOS_DEFAULT_SETTINGS, ...message.settings };
    applyHiding();
  });
})();