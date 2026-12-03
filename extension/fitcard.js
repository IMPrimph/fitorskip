// FitOrSkip on-page fit check: a floating "Fit or skip?" button on LinkedIn job pages that opens a small result card.
// The side panel is only needed for setup and the full view.
(() => {
  document.getElementById('fos-fit-host')?.remove(); // left behind by a copy from before an extension update
  const page = window.__fosPage; // currentJobId, extractJob, settings (from content.js)
  const colors = { apply: '#17804f', check_first: '#a86a00', skip: '#b93a1f' };
  const backgrounds = { apply: '#e8f5ee', check_first: '#fff4dc', skip: '#fdece7' };

  let jobId = null;
  let job = null;
  let open = false;
  let phase = 'idle'; // 'idle' | 'checking' | 'result' | 'error'
  let entry = null;
  let failure = null; // { title, body, fix }
  let notice = ''; // shown when Chrome won't open the side panel from here
  let lookedUp = false; // asked the cache for this job yet?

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
    .launcher:focus-visible, button:focus-visible, summary:focus-visible { outline: 3px solid #ff7a59; outline-offset: 2px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #ff7a59; flex: none; }
    .card { width: min(360px, calc(100vw - 32px)); max-height: min(70vh, 560px); display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden;
      box-shadow: 0 18px 40px -12px rgba(18,55,42,.45), 0 0 0 1px rgba(18,55,42,.12); }
    .bar { display: flex; align-items: center; gap: 6px; padding: 8px 8px 8px 14px; border-bottom: 1px solid #e2e8e5; }
    .job { flex: 1; min-width: 0; font-size: 13px; color: #5d6b65; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .icon { all: unset; cursor: pointer; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; color: #5d6b65; font-size: 15px; }
    .icon:hover { background: #f3f6f4; color: #12372a; }
    .body { overflow: auto; padding: 14px; }
    .verdict { border-radius: 12px; padding: 12px 14px; }
    .word { display: flex; align-items: center; gap: 8px; font: 800 20px/1.2 ui-rounded, 'SF Pro Rounded', system-ui; margin: 0 0 4px; }
    .verdict p { margin: 0; font-size: 15px; }
    .limited { margin-top: 6px; font-size: 12px; font-weight: 600; color: #5d6b65; }
    .concern { border-left: 4px solid #b93a1f; background: #fdece7; border-radius: 4px 10px 10px 4px; padding: 8px 10px; margin-top: 10px; font-size: 13px; }
    .next { border: 1px solid #e2e8e5; border-radius: 12px; padding: 10px 12px; margin-top: 10px; }
    .next h3 { margin: 0 0 2px; font: 700 13px system-ui, sans-serif; color: #12372a; }
    .next p { margin: 0; }
    .ghost { all: unset; cursor: pointer; color: #0a66c2; font-weight: 600; font-size: 13px; }
    .pill { all: unset; cursor: pointer; margin-top: 8px; display: inline-block; padding: 6px 12px; border-radius: 999px; border: 1px solid #c9d3cf; font-weight: 700; font-size: 13px; color: #12372a; }
    details { margin-top: 10px; }
    summary { cursor: pointer; font-weight: 700; color: #0a66c2; padding: 4px 0; }
    .evidence { border-top: 1px solid #e2e8e5; padding: 8px 0; font-size: 13px; }
    .topic { font-weight: 700; margin-bottom: 2px; }
    .status { display: inline-block; font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 999px; margin-left: 6px; background: #f3f6f4; color: #5d6b65; }
    .quote { padding-left: 8px; border-left: 3px solid #e2e8e5; margin: 3px 0; }
    .quote b { color: #5d6b65; font-weight: 600; }
    .foot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; font-size: 12px; color: #5d6b65; }
    .thinking { display: flex; align-items: center; gap: 10px; padding: 6px 2px; font-weight: 600; }
    .spinner { width: 18px; height: 18px; border-radius: 50%; border: 3px solid #e2e8e5; border-top-color: #12372a; animation: spin .9s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
    .error { background: #fdece7; color: #b93a1f; border-radius: 10px; padding: 10px 12px; font-weight: 600; }
    .error div { font-weight: 400; color: #1c2b25; margin-top: 2px; }`;

  function evidenceHtml(item) {
    return `<div class="evidence"><div class="topic">${escapeHtml(item.topic)}<span class="status">${FOS_COPY.statusLabels[item.status]}</span></div>
      <div class="quote"><b>The posting:</b> ${item.postingExcerpt ? `"${escapeHtml(item.postingExcerpt)}"` : 'leaves this unclear.'}</div>
      <div class="quote"><b>You:</b> ${item.profileEvidence ? escapeHtml(item.profileEvidence) : 'your résumé leaves this unclear.'}</div></div>`;
  }

  function bodyHtml() {
    return (notice ? `<div class="error" role="alert">Open FitOrSkip from the toolbar<div>${escapeHtml(notice)}</div></div>` : '') + phaseHtml();
  }

  function phaseHtml() {
    if (phase === 'idle') return '';
    if (phase === 'checking') return '<div class="thinking"><span class="spinner" aria-hidden="true"></span>Checking against your résumé…</div>';
    if (phase === 'error') {
      const action = failure.fix === 'settings' || failure.fix === 'setup' ? '<button class="pill" data-action="full">Open FitOrSkip</button>' : '<button class="pill" data-action="recheck">Try again</button>';
      return `<div class="error" role="alert">${escapeHtml(failure.title)}<div>${escapeHtml(failure.body)}</div></div>${action}`;
    }
    const fit = entry.fit;
    const decision = FOS_COPY.decisions[fit.decision];
    const evidence = [...fit.itemsToReview, ...fit.supportingItems];
    return `<section class="verdict" style="background:${backgrounds[fit.decision]}">
        <h2 class="word" style="color:${colors[fit.decision]}"><span aria-hidden="true">${decision.icon}</span>${decision.word}</h2>
        <p>${escapeHtml(fit.reason)}</p>${fit.evidenceCoverage === 'limited' ? '<div class="limited">Evidence is limited</div>' : ''}</section>
      ${fit.postingConcern ? `<div class="concern"><b>Verify this first.</b> ${escapeHtml(fit.postingConcern.note)} ${escapeHtml(fit.postingConcern.verify)}</div>` : ''}
      <section class="next"><h3>${FOS_COPY.nextStepTitles[fit.nextStep.kind]}</h3><p>${escapeHtml(fit.nextStep.text)}</p>
        ${fit.nextStep.kind === 'ask_recruiter' ? '<button class="pill" data-action="copy">Copy question</button>' : ''}</section>
      ${evidence.length ? `<details><summary>See why</summary>${evidence.map(evidenceHtml).join('')}
        ${fit.unanswered.length ? `<div class="evidence"><div class="topic">Still to confirm</div>${fit.unanswered.map((item) => `<div>• ${escapeHtml(item)}</div>`).join('')}</div>` : ''}</details>` : ''}
      <div class="foot"><span>${entry.cached ? 'Saved check' : 'Checked just now'}</span><button class="ghost" data-action="recheck">Check again</button></div>`;
  }

  function launcherHtml() {
    if (phase === 'result' && !open) {
      const decision = FOS_COPY.decisions[entry.fit.decision];
      return `<button class="launcher" data-action="toggle" aria-expanded="false"><span class="dot" style="background:${colors[entry.fit.decision]}"></span>${decision.word}</button>`;
    }
    return `<button class="launcher" data-action="toggle" aria-expanded="${open}"><span class="dot" aria-hidden="true"></span>${open ? 'Close' : 'Fit or skip?'}</button>`;
  }

  function render() {
    const card = open ? `<div class="card" role="dialog" aria-label="Fit or skip">
        <div class="bar"><span class="job">${escapeHtml(job?.title || 'This job')}${job?.company ? ` · ${escapeHtml(job.company)}` : ''}</span>
          <button class="ghost" data-action="full">Full view</button>
          <button class="icon" data-action="close" aria-label="Close">✕</button></div>
        <div class="body">${bodyHtml()}</div></div>` : '';
    root.innerHTML = `<style>${css}</style><div class="wrap">${card}${launcherHtml()}</div>`;
  }

  function openFullView() {
    // Must be sent straight from the click: Chrome only opens the side panel during a user gesture.
    chrome.runtime.sendMessage({ type: 'openPanel' }).then((reply) => {
      if (reply?.ok) return;
      notice = "Click the puzzle-piece icon at the top right of Chrome, then FitOrSkip. Pin it there so it's always one click away.";
      open = true;
      render();
    });
  }

  async function check(force = false) {
    job = page.extractJob(jobId);
    if (job.description.length < 200) {
      phase = 'error';
      failure = { title: "The job description hasn't loaded", body: 'Wait for "About the job" to appear, then try again.', fix: null };
      return render();
    }
    const checkedJobId = jobId;
    phase = 'checking';
    render();
    const reply = await chrome.runtime.sendMessage({ type: 'check', job, force }).catch(() => null);
    if (checkedJobId !== jobId) return; // the user moved to another job meanwhile
    if (reply?.ok) { entry = reply.result; phase = 'result'; } else {
      failure = fosErrorCopy(reply?.code || 'network', reply?.error || 'Reload the page and try again.');
      phase = 'error';
    }
    render();
  }

  root.addEventListener('click', (clickEvent) => {
    const action = clickEvent.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (action === 'full') return openFullView();
    if (action === 'close') { open = false; notice = ''; return render(); }
    if (action === 'recheck') return check(true);
    if (action === 'copy') {
      navigator.clipboard.writeText(entry.fit.nextStep.text).then(() => { clickEvent.target.textContent = 'Question copied'; });
      return;
    }
    if (action === 'toggle') {
      if (!page.settings().fitReady) return openFullView(); // setup happens in the side panel
      open = !open;
      if (open && phase === 'idle') return check();
      render();
    }
  });
  root.addEventListener('keydown', (keyEvent) => { if (keyEvent.key === 'Escape' && open) { open = false; render(); } });

  // A saved answer (from here or the side panel) shows on the button without spending a new check.
  async function lookUp() {
    const candidate = page.extractJob(jobId);
    if (candidate.description.length < 200) return; // try again on the next tick
    lookedUp = true;
    const lookedUpJobId = jobId;
    const reply = await chrome.runtime.sendMessage({ type: 'check', job: candidate, cacheOnly: true }).catch(() => null);
    if (lookedUpJobId !== jobId || phase === 'checking' || !reply?.ok || !reply.result) return;
    job = candidate; entry = reply.result; phase = 'result';
    render();
  }

  // content.js calls this on every tick with the open job (or null off job pages).
  function update(nextJobId) {
    if (nextJobId !== jobId) {
      jobId = nextJobId;
      job = jobId ? page.extractJob(jobId) : null;
      open = false; phase = 'idle'; entry = null; failure = null; notice = ''; lookedUp = false;
      render();
    }
    host.style.display = jobId ? 'block' : 'none';
    if (jobId && !lookedUp && phase === 'idle' && page.settings().fitReady) lookUp();
  }

  // A check finished somewhere (e.g. the side panel): look again unless this card is mid-check.
  const refresh = () => { if (phase !== 'checking') { lookedUp = false; if (phase !== 'result') phase = 'idle'; if (jobId && page.settings().fitReady) lookUp(); } };
  window.__fosFitCard = { update, refresh, stop: () => host.remove() };
  render();
})();
