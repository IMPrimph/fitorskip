// FitOrSkip content script: hides already viewed/applied job cards and shows a fit panel.
(() => {
  if (window.__fitOrSkip) return;
  window.__fitOrSkip = true;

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
      if (!jobId || cardsByJobId.has(jobId) || link.closest('#fos-panel-host')) continue;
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

  function applyHiding() {
    let hiddenCount = 0;
    let visibleCount = 0;
    for (const { jobId, card, row } of findJobCards()) {
      const hide = shouldHide(jobId, cardStates(card));
      row.classList.toggle('fos-hidden', hide && !showHidden);
      card.classList.toggle('fos-dimmed', hide && showHidden);
      if (hide) hiddenCount++; else visibleCount++;
    }
    updatePill(hiddenCount, visibleCount);
  }

  // ---------- Hidden-jobs pill (shadow DOM so LinkedIn's CSS can't touch it) ----------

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
    const signature = `${hiddenCount}|${visibleCount}|${showHidden}|${Boolean(nextPageButton())}`;
    if (pillHost.dataset.signature === signature) return; // avoid re-rendering on every DOM mutation
    pillHost.dataset.signature = signature;
    pillRoot.innerHTML = FOS_UI.pillHtml({ hiddenCount, visibleCount, showHidden, hasNext: Boolean(nextPageButton()) });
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
      companyAbout: sectionTextAfterHeading(/^About the company$/i).slice(0, 3000),
    };
  }

  // ---------- Fit panel ----------

  let panelHost;
  let panelRoot;
  let panelCollapsed = false;
  let panelJobId = null;
  let lastDescriptionSignature = '';

  function ensurePanel() {
    if (panelHost) return;
    panelHost = document.createElement('div');
    panelHost.id = 'fos-panel-host';
    panelHost.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647';
    panelRoot = panelHost.attachShadow({ mode: 'open' });
    const act = (target) => {
      const action = target.closest('[data-action]')?.dataset.action;
      if (action === 'toggle') { panelCollapsed = !panelCollapsed; renderPanel(panelState); }
      if (action === 'check') requestFit(panelJobId, Boolean(panelState.entry));
      if (action === 'notes') target.closest('.meters')?.toggleAttribute('data-notes');
    };
    panelRoot.addEventListener('click', (clickEvent) => act(clickEvent.target));
    panelRoot.addEventListener('keydown', (keyEvent) => {
      if ((keyEvent.key === 'Enter' || keyEvent.key === ' ') && keyEvent.target.dataset.action === 'toggle') { keyEvent.preventDefault(); act(keyEvent.target); }
    });
    document.body.appendChild(panelHost);
  }

  function renderPanel(state) {
    ensurePanel();
    panelHost.style.display = state.hidden ? 'none' : 'block';
    if (state.hidden) return;
    panelRoot.innerHTML = FOS_UI.panelHtml({ ...state, collapsed: panelCollapsed, provider: settings.provider });
  }

  let panelState = { hidden: true };
  function setPanel(state) { panelState = state; renderPanel(state); }

  async function requestFit(jobId, force) {
    if (!jobId) return;
    const job = extractJob(jobId);
    if (job.description.length < 200) return setPanel({ status: 'nodesc' });
    setPanel({ status: 'loading', entry: panelState.entry });
    const reply = await chrome.runtime.sendMessage({ type: 'fit', job, force });
    if (jobId !== panelJobId) return; // user moved to another job meanwhile
    setPanel(reply.ok ? { status: 'done', entry: reply.entry } : { status: 'error', error: reply.error });
  }

  async function showCachedOrIdle(jobId) {
    const reply = await chrome.runtime.sendMessage({ type: 'cachedFit', jobId });
    if (jobId !== panelJobId) return false;
    if (reply?.entry) { setPanel({ status: 'done', entry: reply.entry }); return true; }
    setPanel({ status: 'idle' });
    return false;
  }

  // Waits until the detail pane shows a description that isn't the previous job's, then checks fit.
  let jobWatchTimer;
  function onJobChanged(jobId) {
    clearInterval(jobWatchTimer);
    panelJobId = jobId;
    if (jobId) openedThisSession.add(jobId);
    if (!jobId || !settings.fitEnabled) return setPanel({ hidden: true }); // fit check is optional; hiding works without it
    const previousSignature = lastDescriptionSignature;
    showCachedOrIdle(jobId).then((hadCache) => {
      if (hadCache || !settings.autoFit) return;
      let attempts = 0;
      let stableSignature = '';
      jobWatchTimer = setInterval(() => {
        attempts++;
        if (jobId !== panelJobId || attempts > 30) return clearInterval(jobWatchTimer);
        const description = extractJob(jobId).description;
        const signature = description.slice(0, 300);
        if (description.length < 200 || signature === previousSignature) return;
        if (signature !== stableSignature) { stableSignature = signature; return; } // wait one more tick so it's settled
        clearInterval(jobWatchTimer);
        lastDescriptionSignature = signature;
        requestFit(jobId, false);
      }, 600);
    });
  }

  // ---------- Wiring ----------

  let lastUrl = '';
  let lastJobId = null;
  let scheduled = false;
  function tick() {
    scheduled = false;
    applyHiding();
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      const jobId = location.pathname.startsWith('/jobs') ? currentJobId() : null;
      if (jobId !== lastJobId) {
        if (lastJobId) lastDescriptionSignature = extractJob(lastJobId).description.slice(0, 300) || lastDescriptionSignature;
        lastJobId = jobId;
        onJobChanged(jobId);
      }
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(tick, 250);
  }

  loadFosSettings().then((loaded) => {
    settings = loaded;
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    setInterval(schedule, 1000); // catches SPA URL changes that don't mutate the DOM
    tick();
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (!changes.settings) return;
    const fitWasEnabled = settings.fitEnabled;
    settings = { ...FOS_DEFAULT_SETTINGS, ...changes.settings.newValue };
    applyHiding();
    if (fitWasEnabled !== settings.fitEnabled) onJobChanged(lastJobId);
  });
})();
