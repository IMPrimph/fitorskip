// FitOrSkip on-page fit check: a floating "Fit or skip?" button on LinkedIn job pages that opens a small result card.
// The side panel is only needed for setup and the full view.
(() => {
  document.getElementById('fos-fit-host')?.remove(); // left behind by a copy from before an extension update
  const page = window.__fosPage;

  let jobId = null;
  let job = null;
  let open = false;
  let phase = 'idle'; // 'idle' | 'checking' | 'result' | 'error'
  let entry = null;
  let failure = null; // { title, body, fix }
  let notice = ''; // shown when Chrome won't open the side panel from here
  let hiddenCompany = null; // company just hidden with "Hide company", offered for undo
  let toastTimer;

  const host = document.createElement('div');
  host.id = 'fos-fit-host';
  host.style.cssText = 'position:fixed;right:16px;bottom:72px;z-index:2147483646;display:none';
  const root = host.attachShadow({ mode: 'open' });
  document.body.appendChild(host);

  function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  }

  const css = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; font: 14px/1.45 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; }
    svg { flex: none; display: block; }
    button { font: inherit; }
    button:focus-visible { outline: 2px solid #1971c2; outline-offset: 2px; }
    .launcher { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 999px; background: #1f2430; color: #fff;
      font: 650 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; box-shadow: 0 10px 24px -10px rgba(15,19,26,.55); transition: background-color 150ms ease-out; }
    .launcher:hover { background: #353c48; }
    .launcher:focus-visible { outline: 2px solid #1971c2; outline-offset: 2px; }
    .card { width: min(380px, calc(100vw - 32px)); max-height: min(540px, calc(100dvh - 138px)); display: flex; flex-direction: column; background: #fff; border-radius: 12px; overflow: hidden;
      border: 1px solid rgba(17,24,39,.08); box-shadow: 0 20px 44px -16px rgba(17,24,39,.4); }
    .bar { display: flex; align-items: flex-start; gap: 8px; padding: 12px 8px 10px 16px; border-bottom: 1px solid #eef0f2; }
    .job { flex: 1; min-width: 0; padding-top: 4px; font-size: 13px; line-height: 1.35; font-weight: 650; overflow-wrap: anywhere; }
    .company { display: block; font-size: 12px; font-weight: 400; color: #5b6270; }
    .icon { all: unset; cursor: pointer; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; color: #5b6270; }
    .icon:hover { background: #f1f3f5; color: #111827; }
    .body { overflow: auto; padding: 14px 16px 12px; overflow-wrap: anywhere; }
    .badge { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border-radius: 999px; font-weight: 650; font-size: 14px; }
    .headline { margin: 10px 0 0; font-size: 16px; line-height: 1.35; font-weight: 650; }
    .facts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
    .fact { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 6px; background: #f1f3f5; color: #343b46; font-size: 12.5px; font-weight: 600; }
    .fact svg { color: #5b6270; }
    .compare { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #f8f9fa; border: 1px solid #eef0f2; display: grid; gap: 6px; font-size: 13.5px; }
    .compare b { font-weight: 650; }
    .note { display: flex; gap: 8px; align-items: flex-start; margin-top: 10px; font-size: 13px; color: #4a5260; }
    .note svg { margin-top: 1px; color: #5b6270; }
    .alert { display: flex; gap: 10px; align-items: flex-start; margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: #fdeceb; color: #7a1d14; font-size: 13px; }
    .alert svg { color: #b42318; margin-top: 1px; }
    .alert b { display: block; color: #b42318; font-weight: 650; }
    .foot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; padding-top: 8px; border-top: 1px solid #eef0f2; }
    .link { all: unset; cursor: pointer; padding: 6px 2px; color: #1971c2; font-weight: 600; font-size: 13px; border-radius: 4px; }
    .link:hover { text-decoration: underline; text-underline-offset: 3px; }
    .action { all: unset; cursor: pointer; margin-top: 10px; display: inline-flex; align-items: center; height: 32px; padding: 0 14px; border-radius: 8px; background: #1f2430; color: #fff; font-weight: 650; font-size: 13px; }
    .action:hover { background: #353c48; }
    .status { font-size: 13px; color: #4a5260; margin-bottom: 10px; }
    .skeleton { height: 12px; border-radius: 6px; margin-top: 8px; background: linear-gradient(90deg, #eef0f2 0%, #f8f9fa 50%, #eef0f2 100%); background-size: 200% 100%; animation: shimmer 1.2s ease-in-out infinite; }
    .skeleton.chip { width: 110px; height: 26px; border-radius: 999px; margin-top: 0; }
    @keyframes shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    .row { display: flex; align-items: center; gap: 8px; }
    .hide-co { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 999px; background: #fff; color: #111827;
      border: 1px solid rgba(17,24,39,.12); font-weight: 600; font-size: 13px; box-shadow: 0 10px 24px -12px rgba(17,24,39,.35); transition: background-color 150ms ease-out; }
    .hide-co:hover { background: #f1f3f5; }
    .hide-co:focus-visible { outline: 2px solid #1971c2; outline-offset: 2px; }
    .hide-co svg { color: #4a5260; }
    .toast { display: flex; align-items: center; gap: 12px; max-width: min(380px, calc(100vw - 32px)); padding: 8px 8px 8px 14px; border-radius: 10px; background: #1f2430; color: #fff;
      font-size: 13px; box-shadow: 0 10px 24px -10px rgba(15,19,26,.55); overflow-wrap: anywhere; }
    .toast .link { color: #8cc4ff; flex: none; padding: 4px 6px; }
    @media (max-width: 719px) { .hide-co .label { display: none; } .hide-co { padding: 0 12px; } }
    @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } .launcher, .hide-co { transition: none; } }`;

  // Location · work mode · pay · experience asked, as icon chips you can read in one glance.
  function factsHtml(facts) {
    if (!facts) return '';
    const items = [['mapPin', facts.location], ['building', FOS_COPY.workModes[facts.workMode]], ['cash', facts.pay], ['stairs', facts.experienceAsked]].filter(([, value]) => value);
    return items.length ? `<div class="facts">${items.map(([icon, value]) => `<span class="fact">${fosIcon(icon, 14)}${escapeHtml(value)}</span>`).join('')}</div>` : '';
  }

  // One comparison: the strongest match for "apply", otherwise the most important gap.
  function comparisonHtml(fit) {
    const item = fit.decision === 'apply' ? fit.matches[0] || fit.gaps[0] : fit.gaps[0] || fit.matches[0];
    if (!item) return '';
    const asks = item.postingQuote ? `“${escapeHtml(item.postingQuote)}”` : escapeHtml(item.requirement);
    const yours = item.evidence ?? item.detail;
    return `<div class="compare"><div><b>Job asks</b> ${asks}</div>${yours ? `<div><b>You</b> ${escapeHtml(yours)}</div>` : ''}</div>`;
  }

  function alertHtml(title, body, icon = 'alertCircle') {
    return `<div class="alert" role="alert">${fosIcon(icon, 16)}<div><b>${escapeHtml(title)}</b>${escapeHtml(body)}</div></div>`;
  }

  function bodyHtml() {
    return (notice ? alertHtml('Open FitOrSkip from the toolbar', notice) : '') + phaseHtml();
  }

  function phaseHtml() {
    if (phase === 'idle') return '';
    if (phase === 'checking') {
      return `<div class="status" role="status">Checking against your résumé…</div><div class="skeleton chip"></div>
        <div class="skeleton" style="width:92%;margin-top:12px"></div><div class="skeleton" style="width:70%"></div><div class="skeleton" style="width:84%;margin-top:14px"></div>`;
    }
    if (phase === 'error') {
      const action = failure.fix === 'settings' || failure.fix === 'setup' ? '<button class="action" data-action="full">Open FitOrSkip</button>' : '<button class="action" data-action="recheck">Try again</button>';
      return alertHtml(failure.title, failure.body) + action;
    }
    const fit = entry.fit;
    const [text, background, icon] = FOS_TONES[fit.decision] || FOS_TONES.long_shot;
    return `<div class="badge" style="color:${text};background:${background}">${fosIcon(icon, 15, 2.25)}${escapeHtml(FOS_COPY.decisions[fit.decision].word)}</div>
      <p class="headline">${escapeHtml(fit.headline)}</p>
      ${factsHtml(fit.facts)}
      ${comparisonHtml(fit)}
      ${fit.unclear ? `<div class="note">${fosIcon('helpCircle', 15)}<span>${escapeHtml(fit.unclear)}</span></div>` : ''}
      ${fit.postingConcern ? alertHtml('Check this before applying', `${fit.postingConcern.note} ${fit.postingConcern.verify}`, 'alertTriangle') : ''}
      <div class="foot"><button class="link" data-action="full">Full view</button><button class="link" data-action="recheck">Check again</button></div>`;
  }

  function launcherHtml() {
    const company = page.openJob()?.company?.trim();
    const hideButton = company ? `<button class="hide-co" data-action="hide-company" title="Hide all jobs from ${escapeHtml(company)}" aria-label="Hide all jobs from ${escapeHtml(company)}">${fosIcon('eyeOff', 16)}<span class="label">Hide company</span></button>` : '';
    const toast = hiddenCompany ? `<div class="toast" role="status"><span>Hiding jobs from <b>${escapeHtml(hiddenCompany)}</b></span><button class="link" data-action="undo-hide">Undo</button></div>` : '';
    return `${toast}<div class="row">${hideButton}<button class="launcher" data-action="toggle" aria-expanded="${open}">${open ? `${fosIcon('x', 16, 2)}Close` : 'Fit or skip?'}</button></div>`;
  }

  // Adds the open job's company to Hide companies; the background saves it and every LinkedIn tab re-hides.
  function hideCompany() {
    const company = page.openJob()?.company?.trim();
    if (!company) return;
    chrome.runtime.sendMessage({ type: 'hideCompany', company }).catch(() => null).then((reply) => {
      if (!reply?.ok) return;
      hiddenCompany = company;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { hiddenCompany = null; render(); }, 8000);
      render();
    });
  }

  function undoHideCompany() {
    const company = hiddenCompany;
    hiddenCompany = null;
    clearTimeout(toastTimer);
    render();
    chrome.runtime.sendMessage({ type: 'unhideCompany', company }).catch(() => {});
  }

  function render() {
    const focusedAction = root.activeElement?.dataset.action;
    const card = open ? `<div class="card" role="dialog" aria-label="Fit or skip">
        <div class="bar"><span class="job">${escapeHtml(job?.title || 'This job')}${job?.company ? `<span class="company">${escapeHtml(job.company)}</span>` : ''}</span>
          <button class="icon" data-action="close" aria-label="Close">${fosIcon('x', 18)}</button></div>
        <div class="body">${bodyHtml()}</div></div>` : '';
    root.innerHTML = `<style>${css}</style><div class="wrap">${card}${launcherHtml()}</div>`;
    if (focusedAction) (root.querySelector(`[data-action="${focusedAction}"]`) || root.querySelector(open ? '.icon' : '.launcher'))?.focus();
  }

  function openFullView() {
    // Must be sent straight from the click: Chrome only opens the side panel during a user gesture.
    const openedFor = jobId;
    chrome.runtime.sendMessage({ type: 'openPanel', job: phase === 'result' ? job : null }).catch(() => null).then((reply) => {
      if (jobId !== openedFor) return;
      if (reply?.ok) { open = false; return render(); }
      notice = "Click the puzzle-piece icon at the top right of Chrome, then FitOrSkip. Pin it there so it's always one click away.";
      open = true;
      render();
    });
  }

  async function check(force = false) {
    if (phase === 'checking') return;
    const candidate = page.openJob();
    if (!candidate) return update(null);
    if (candidate.id !== jobId) return update(candidate.id);
    job = candidate;
    if (job.description.length < 200) {
      phase = 'error';
      failure = { title: "The job description hasn't loaded", body: 'Wait for "About the job" to appear, then try again.', fix: null };
      return render();
    }
    phase = 'checking';
    render();
    const reply = await chrome.runtime.sendMessage({ type: 'check', job, force }).catch(() => null);
    if (job !== candidate || page.openJob()?.id !== candidate.id) return;
    if (reply?.ok) { entry = reply.result; phase = 'result'; } else {
      failure = fosErrorCopy(reply?.code || 'network', reply?.error || 'Reload the page and try again.');
      phase = 'error';
    }
    render();
  }

  root.addEventListener('click', (clickEvent) => {
    if (!clickEvent.isTrusted) return;
    const action = clickEvent.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (action === 'full') return openFullView();
    if (action === 'close') return close();
    if (action === 'recheck') return check(true);
    if (action === 'hide-company') return hideCompany();
    if (action === 'undo-hide') return undoHideCompany();
    if (action === 'toggle') {
      if (open) return close();
      if (!page.settings().fitReady) return openFullView(); // setup happens in the side panel
      const currentId = page.openJob()?.id ?? null;
      update(currentId);
      if (!currentId) return;
      open = true;
      if (phase === 'idle' || phase === 'result') check();
      else render();
      root.querySelector('[data-action="close"]')?.focus();
    }
  });

  function close() {
    open = false;
    notice = '';
    render();
    root.querySelector('.launcher').focus();
  }
  root.addEventListener('keydown', (keyEvent) => { if (keyEvent.key === 'Escape' && open) close(); });

  // content.js calls this on every tick with the open job (or null off job pages).
  function update(nextJobId) {
    if (nextJobId !== jobId) {
      jobId = nextJobId;
      job = null;
      open = false; phase = 'idle'; entry = null; failure = null; notice = '';
      render();
    }
    host.style.display = jobId ? 'block' : 'none';
  }

  window.__fosFitCard = { update, stop: () => host.remove() };
  render();
})();
