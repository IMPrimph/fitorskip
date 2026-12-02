// FitOrSkip UI rendering (pure: state in, HTML out). Shared by the content script and the preview page.
const FOS_UI = (() => {
  const verdictStyles = {
    apply: { color: '#1f9d6b', word: 'Apply' },
    maybe: { color: '#e8a317', word: 'Maybe' },
    skip: { color: '#ff5a3c', word: 'Skip' },
  };
  const dimensionLabels = {
    coreStack: 'Stack', aiRelevance: 'AI / agents', levelAndYears: 'Level & years', locationAndVisa: 'Location & visa',
    domainAndProduct: 'Domain', companyStage: 'Company', compensationSignal: 'Pay',
  };
  const loadingLines = ['Reading the fine print…', 'Comparing the stack…', 'Counting the years they want…', 'Checking location and visa…', 'Weighing it up…'];

  function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  }

  const css = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .card { width: 352px; max-height: 74vh; display: flex; flex-direction: column; background: #fff; color: #12372a;
      border-radius: 16px; box-shadow: 0 18px 40px -12px rgba(18,55,42,.45), 0 0 0 1px rgba(18,55,42,.12); font: 13px/1.45 system-ui, -apple-system, sans-serif; overflow: hidden; }
    .bar { display: flex; align-items: center; gap: 8px; padding: 9px 10px 9px 14px; background: #12372a; color: #fff; cursor: pointer; user-select: none; }
    .brand { font: 800 13px ui-rounded, 'SF Pro Rounded', system-ui; letter-spacing: .01em; }
    .brand b { color: #ff7a59; }
    .grow { flex: 1; }
    .mini { font: 800 13px ui-rounded, system-ui; padding: 1px 8px; border-radius: 999px; color: #fff; }
    .chev { width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; opacity: .8; }
    .bar:hover .chev { background: rgba(255,255,255,.12); opacity: 1; }
    .body { overflow: auto; padding: 14px; }
    .hero { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: center; margin-bottom: 10px; position: relative; }
    .score { width: 74px; height: 74px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(var(--v) calc(var(--s) * 1%), #edf1ef 0); }
    .score span { width: 60px; height: 60px; border-radius: 50%; background: #fff; display: grid; place-items: center; font: 800 26px ui-rounded, 'SF Pro Rounded', system-ui; color: #12372a; }
    .headline { font-weight: 650; font-size: 13.5px; line-height: 1.35; padding-right: 74px; }
    .stamp { position: absolute; right: 2px; top: -2px; transform: rotate(-11deg); border: 3px solid var(--v); color: var(--v); border-radius: 8px;
      padding: 0 7px; font: 900 15px ui-rounded, 'SF Pro Rounded', system-ui; letter-spacing: .06em; text-transform: uppercase; background: rgba(255,255,255,.85);
      animation: thunk .42s cubic-bezier(.2,1.6,.4,1) both; }
    @keyframes thunk { 0% { opacity: 0; transform: rotate(-11deg) scale(2.2); } 60% { opacity: 1; } 100% { transform: rotate(-11deg) scale(1); } }
    @media (prefers-reduced-motion: reduce) { .stamp { animation: none; } .dot { animation: none !important; } }
    .section { margin-top: 12px; }
    .section h4 { margin: 0 0 6px; font: 700 11.5px system-ui; color: #5f6b73; }
    .meter { display: grid; grid-template-columns: 96px 1fr 18px; align-items: center; gap: 8px; padding: 3px 0; }
    .meter .name { font-weight: 600; font-size: 12px; }
    .track { height: 8px; border-radius: 999px; background: #edf1ef; overflow: hidden; }
    .track i { display: block; height: 100%; border-radius: 999px; }
    .meter .num { font: 800 12px ui-rounded, system-ui; text-align: right; }
    .note { grid-column: 1 / -1; font-size: 11.5px; color: #5f6b73; margin: -1px 0 3px; }
    .meters h4 { display: flex; align-items: baseline; gap: 6px; }
    .meters h4 button { all: unset; cursor: pointer; font-weight: 500; color: #0a66c2; }
    .meters h4 button:focus-visible { outline: 2px solid #ff7a59; border-radius: 3px; }
    .meters:not([data-notes]) .note { display: none; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { padding: 4px 9px; border-radius: 10px; font-size: 12px; line-height: 1.3; }
    .chip.bad { background: #ffe9e4; color: #a3270f; font-weight: 600; }
    .list { margin: 0; padding: 0; list-style: none; }
    .list li { position: relative; padding: 3px 0 3px 18px; }
    .list li::before { position: absolute; left: 0; top: 3px; font-weight: 800; }
    .list.gaps li::before { content: '–'; color: #e8a317; }
    .list.good li::before { content: '+'; color: #1f9d6b; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
    .fact { background: #f4f7f5; border-radius: 10px; padding: 8px 10px; }
    .fact h5 { margin: 0 0 2px; font: 700 11px system-ui; color: #5f6b73; }
    .lead { margin-top: 12px; border-left: 4px solid #ff7a59; background: #fff6f2; border-radius: 4px 10px 10px 4px; padding: 8px 10px; }
    .lead h5 { margin: 0 0 2px; font: 700 11px system-ui; color: #a3401f; }
    .foot { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-top: 1px solid #edf1ef; color: #5f6b73; font-size: 11.5px; }
    button.go { font: 800 13px ui-rounded, 'SF Pro Rounded', system-ui; border: 0; border-radius: 999px; padding: 7px 14px; cursor: pointer; background: #12372a; color: #fff;
      box-shadow: 0 3px 0 #0a2219; transition: transform .08s, box-shadow .08s; }
    button.go:hover { background: #1b4a39; }
    button.go:active { transform: translateY(2px); box-shadow: 0 1px 0 #0a2219; }
    button.go:focus-visible, .bar:focus-visible { outline: 3px solid #ff7a59; outline-offset: 2px; }
    button.ghost { all: unset; cursor: pointer; color: #0a66c2; font-weight: 600; }
    button.ghost:focus-visible { outline: 2px solid #ff7a59; border-radius: 4px; }
    .empty { text-align: center; padding: 6px 4px 2px; }
    .empty p { margin: 0 0 12px; color: #5f6b73; }
    .empty strong { display: block; font: 800 17px ui-rounded, 'SF Pro Rounded', system-ui; color: #12372a; margin-bottom: 2px; }
    .thinking { display: flex; align-items: center; gap: 10px; padding: 8px 2px; color: #12372a; font-weight: 600; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #ff7a59; animation: bob 1s ease-in-out infinite; }
    .dot:nth-child(2) { animation-delay: .15s; background: #e8a317; } .dot:nth-child(3) { animation-delay: .3s; background: #1f9d6b; }
    @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
    .error { background: #ffe9e4; color: #a3270f; border-radius: 10px; padding: 10px 12px; font-weight: 600; }
    .error p { margin: 6px 0 0; font-weight: 400; color: #5f6b73; }
    code { font: 11.5px ui-monospace, Menlo, monospace; background: #f4f7f5; padding: 1px 5px; border-radius: 4px; color: #12372a; }`;

  function meters(dimensions) {
    if (!dimensions) return '';
    const rows = Object.entries(dimensionLabels).filter(([key]) => dimensions[key]).map(([key, label]) => {
      const { score, note } = dimensions[key];
      const color = score >= 7 ? '#1f9d6b' : score >= 4 ? '#e8a317' : '#ff5a3c';
      return `<div class="meter"><span class="name">${label}</span><span class="track"><i style="width:${score * 10}%;background:${color}"></i></span><span class="num">${score}</span><span class="note">${escapeHtml(note)}</span></div>`;
    }).join('');
    return `<div class="meters section"><h4>Scorecard <button data-action="notes">why?</button></h4>${rows}</div>`;
  }

  function listSection(title, items, className) {
    if (!items?.length) return '';
    return `<div class="section"><h4>${title}</h4><ul class="list ${className}">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`;
  }

  function panelHtml(state) {
    const fit = state.entry?.fit;
    const verdict = fit ? verdictStyles[fit.verdict] || verdictStyles.maybe : null;
    const providerName = state.provider === 'codex' ? 'Codex' : 'Claude';
    let body;
    if (state.status === 'loading') {
      const line = loadingLines[Math.floor(Date.now() / 1000) % loadingLines.length];
      body = `<div class="thinking"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span>${providerName} is on it. ${line}</span></div>`;
    } else if (state.status === 'error') {
      body = `<div class="error">${escapeHtml(state.error)}<p>Is the companion running (<code>npx fitorskip</code>) and is its pairing code saved in the FitOrSkip popup?</p></div>`;
    } else if (state.status === 'nodesc') {
      body = `<div class="thinking"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span>Waiting for the job description to load…</span></div>`;
    } else if (fit) {
      body = `<div class="hero" style="--v:${verdict.color};--s:${fit.score}">
          <div class="score"><span>${fit.score}</span></div>
          <div class="headline">${escapeHtml(fit.headline)}</div>
          <div class="stamp" aria-label="Verdict: ${verdict.word}">${verdict.word}</div>
        </div>
        ${fit.dealbreakers?.length ? `<div class="section"><h4>Dealbreakers</h4><div class="chips">${fit.dealbreakers.map((item) => `<span class="chip bad">${escapeHtml(item)}</span>`).join('')}</div></div>` : ''}
        ${meters(fit.dimensions)}
        ${listSection('Gaps', fit.gaps, 'gaps')}
        ${listSection('Strengths', fit.strengths, 'good')}
        <div class="facts"><div class="fact"><h5>They ask for</h5>${escapeHtml(fit.experienceRequired)}</div><div class="fact"><h5>Location & visa</h5>${escapeHtml(fit.locationAndVisa)}</div></div>
        <div class="lead"><h5>Lead with</h5>${escapeHtml(fit.positioning)}</div>`;
    } else {
      body = `<div class="empty"><strong>Should you apply?</strong><p>${providerName} reads the whole description and grades it against your profile.</p><button class="go" data-action="check">Fit or skip?</button></div>`;
    }
    const footer = fit && state.status !== 'loading'
      ? `<div class="foot"><span>${state.entry.cached ? 'Saved' : 'Checked'} ${new Date(state.entry.checkedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span><span class="grow"></span><button class="ghost" data-action="check">Re-check</button></div>`
      : '';
    return `<style>${css}</style>
      <div class="card" role="region" aria-label="FitOrSkip job fit">
        <div class="bar" data-action="toggle" tabindex="0" role="button" aria-expanded="${!state.collapsed}">
          <span class="brand">Fit<b>Or</b>Skip</span>
          ${fit && state.collapsed ? `<span class="mini" style="background:${verdict.color}">${fit.score} · ${verdict.word}</span>` : ''}
          <span class="grow"></span><span class="chev" aria-hidden="true">${state.collapsed ? '▴' : '▾'}</span>
        </div>
        ${state.collapsed ? '' : `<div class="body">${body}</div>${footer}`}
      </div>`;
  }

  // ---------- Hidden-jobs pill ----------
  const pillCss = `
    :host { all: initial; }
    .pill { display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 12px; border-radius: 999px; background: #12372a; color: #fff;
      font: 600 13px system-ui, -apple-system, sans-serif; box-shadow: 0 10px 24px -10px rgba(18,55,42,.6); }
    .badge { width: 26px; height: 26px; border-radius: 50%; background: #ff7a59; display: grid; place-items: center; }
    .count { font: 800 14px ui-rounded, 'SF Pro Rounded', system-ui; }
    button { all: unset; cursor: pointer; padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,.12); font-weight: 700; }
    button:hover { background: rgba(255,255,255,.22); }
    button:focus-visible { outline: 2px solid #ff7a59; }
    button.next { background: #ff7a59; color: #12372a; }`;

  function pillHtml({ hiddenCount, visibleCount, showHidden, hasNext }) {
    const allSeen = visibleCount === 0 && hiddenCount > 0;
    const label = allSeen ? `All <span class="count">${hiddenCount}</span> here already seen`
      : `Swept <span class="count">${hiddenCount}</span> job${hiddenCount === 1 ? '' : 's'} you've seen`;
    return `<style>${pillCss}</style><div class="pill" role="status"><span class="badge" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#12372a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 20 20 4"/></svg></span><span>${label}</span>
      ${hiddenCount ? `<button data-action="peek">${showHidden ? 'Hide again' : 'Peek'}</button>` : ''}
      ${allSeen && hasNext ? '<button class="next" data-action="next">Next page</button>' : ''}</div>`;
  }

  return { panelHtml, pillHtml, loadingLines };
})();
