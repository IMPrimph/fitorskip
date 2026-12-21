// FitOrSkip on-page fit check: a floating "Fit or skip?" button on LinkedIn job pages that opens a small result card.
// The side panel is only needed for setup and the full view.
(() => {
  document.getElementById('fos-fit-host')?.remove(); // left behind by a copy from before an extension update
  const page = window.__fosPage;
  const colors = { apply: '#17623e', long_shot: '#775000', skip: '#9a351f' };
  const backgrounds = { apply: '#e8f5ee', long_shot: '#fff4dc', skip: '#fdece7' };

  let jobId = null;
  let job = null;
  let open = false;
  let phase = 'idle'; // 'idle' | 'checking' | 'result' | 'error'
  let entry = null;
  let failure = null; // { title, body, fix }
  let notice = ''; // shown when Chrome won't open the side panel from here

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
    .wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1c2b25; }
    .launcher { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 999px; background: #12372a; color: #fff;
      font: 700 14px system-ui, -apple-system, sans-serif; box-shadow: 0 10px 24px -10px rgba(18,55,42,.7); }
    .launcher:hover { background: #1b4a39; }
    button:focus-visible { outline: 3px solid #ff7a59; outline-offset: 2px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #ff7a59; flex: none; }
    .card { width: min(380px, calc(100vw - 32px)); max-height: min(520px, calc(100dvh - 138px)); display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden;
      box-shadow: 0 18px 40px -12px rgba(18,55,42,.45), 0 0 0 1px rgba(18,55,42,.12); }
    .bar { display: flex; align-items: start; gap: 10px; padding: 8px 8px 8px 16px; border-bottom: 1px solid #e2e8e5; }
    .job { flex: 1; min-width: 0; padding: 6px 0; font-size: 13px; line-height: 1.35; font-weight: 650; overflow-wrap: anywhere; }
    .company { display: block; font-size: 12px; font-weight: 400; color: #5d6b65; }
    .icon { all: unset; cursor: pointer; width: 36px; height: 36px; flex: none; display: grid; place-items: center; border-radius: 8px; color: #5d6b65; font-size: 16px; }
    .icon:hover { background: #f3f6f4; color: #12372a; }
    .body { overflow: auto; padding: 16px; overflow-wrap: anywhere; }
    .verdict { border-radius: 12px; padding: 12px 14px; }
    .word { display: flex; align-items: center; gap: 8px; font: 800 20px/1.2 ui-rounded, 'SF Pro Rounded', system-ui; margin: 0 0 4px; }
    .verdict p { margin: 0; font-size: 15px; }
    .concern { border-left: 4px solid #b93a1f; background: #fdece7; border-radius: 4px 10px 10px 4px; padding: 8px 10px; margin-top: 10px; font-size: 13px; }
    .comparison { display: grid; gap: 10px; margin: 12px 0 0; padding: 2px 2px 0; }
    .comparison dt { font-weight: 700; font-size: 13px; color: #12372a; }
    .comparison dd { margin: 2px 0 0; font-size: 14px; }
    .ghost { all: unset; cursor: pointer; border-radius: 5px; padding: 6px 3px; color: #0a66c2; font-weight: 650; font-size: 13px; }
    .ghost:hover { text-decoration: underline; }
    .pill { all: unset; cursor: pointer; margin-top: 8px; display: inline-block; padding: 6px 12px; border-radius: 999px; border: 1px solid #c9d3cf; font-weight: 700; font-size: 13px; color: #12372a; }
    .foot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; padding-top: 6px; border-top: 1px solid #e2e8e5; }
    .foot button { min-height: 36px; box-sizing: border-box; }
    .thinking { display: flex; align-items: center; gap: 10px; padding: 6px 2px; font-weight: 600; }
    .spinner { width: 18px; height: 18px; border-radius: 50%; border: 3px solid #e2e8e5; border-top-color: #12372a; animation: spin .9s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
    .error { background: #fdece7; color: #b93a1f; border-radius: 10px; padding: 10px 12px; font-weight: 600; }
    .error div { font-weight: 400; color: #1c2b25; margin-top: 2px; }
    .facts { margin: 10px 2px 0; font-size: 13px; font-weight: 600; color: #5d6b65; }
    .unclear { margin-top: 12px; padding: 8px 10px; border-radius: 10px; background: #f3f6f4; font-size: 13px; }`;

  // One comparison: the strongest match for "apply", otherwise the most important gap.
  function comparisonHtml(fit) {
    const item = fit.decision === 'apply' ? fit.matches[0] || fit.gaps[0] : fit.gaps[0] || fit.matches[0];
    if (!item) return '';
    const asks = item.postingQuote ? `“${escapeHtml(item.postingQuote)}”` : escapeHtml(item.requirement);
    const yours = item.evidence ?? item.detail;
    return `<dl class="comparison">
      <div><dt>What the job asks for</dt><dd>${asks}</dd></div>
      ${yours ? `<div><dt>Your profile</dt><dd>${escapeHtml(yours)}</dd></div>` : ''}
    </dl>`;
  }

  function bodyHtml() {
    return (notice ? `<div class="error" role="alert">Open FitOrSkip from the toolbar<div>${escapeHtml(notice)}</div></div>` : '') + phaseHtml();
  }

  function phaseHtml() {
    if (phase === 'idle') return '';
    if (phase === 'checking') return '<div class="thinking" role="status"><span class="spinner" aria-hidden="true"></span>Checking against your résumé…</div>';
    if (phase === 'error') {
      const action = failure.fix === 'settings' || failure.fix === 'setup' ? '<button class="pill" data-action="full">Open FitOrSkip</button>' : '<button class="pill" data-action="recheck">Try again</button>';
      return `<div class="error" role="alert">${escapeHtml(failure.title)}<div>${escapeHtml(failure.body)}</div></div>${action}`;
    }
    const fit = entry.fit;
    const decision = FOS_COPY.decisions[fit.decision];
    const facts = fosFactsLine(fit.facts);
    return `<section class="verdict" style="background:${backgrounds[fit.decision]}">
        <h2 class="word" style="color:${colors[fit.decision]}"><span aria-hidden="true">${decision.icon}</span>${decision.word}</h2>
        <p>${escapeHtml(fit.headline)}</p></section>
      ${facts ? `<p class="facts">${escapeHtml(facts)}</p>` : ''}
      ${comparisonHtml(fit)}
      ${fit.unclear ? `<div class="unclear">${escapeHtml(fit.unclear)}</div>` : ''}
      ${fit.postingConcern ? `<div class="concern"><b>Verify this first.</b> ${escapeHtml(fit.postingConcern.note)} ${escapeHtml(fit.postingConcern.verify)}</div>` : ''}
      <div class="foot"><button class="ghost" data-action="full">Full view</button><button class="ghost" data-action="recheck">Check again</button></div>`;
  }

  function launcherHtml() {
    return `<button class="launcher" data-action="toggle" aria-expanded="${open}"><span class="dot" aria-hidden="true"></span>${open ? 'Close' : 'Fit or skip?'}</button>`;
  }

  function render() {
    const focusedAction = root.activeElement?.dataset.action;
    const card = open ? `<div class="card" role="dialog" aria-label="Fit or skip">
        <div class="bar"><span class="job">${escapeHtml(job?.title || 'This job')}${job?.company ? `<span class="company">${escapeHtml(job.company)}</span>` : ''}</span>
          <button class="icon" data-action="close" aria-label="Close">✕</button></div>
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
