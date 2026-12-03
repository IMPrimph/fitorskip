// Fake chrome.* APIs so the side panel can be rendered as a normal page for screenshots (never shipped).
(() => {
  const params = new URLSearchParams(location.search);
  const sampleProfile = { revision: 1, fileName: 'priya-resume.pdf', resumeText: 'Product Designer at Ledgerly, 2021–now. Redesigned billing workflows used by 40k customers. Ran usability tests on new prototypes.', preferences: params.get('prefs') ? { where: 'Remote in India', minimumPay: '₹25 lakh a year base', dealBreakers: '' } : {} };
  const storage = {};
  if (params.get('profile')) storage.profile = sampleProfile;
  storage.settings = { connection: { mode: params.get('mode') || 'none', anthropicModel: 'claude-sonnet-5-5', openaiModel: '', localProvider: 'claude', localModel: '', pairingCode: '' }, hideViewed: true, hideApplied: true, hidePromoted: false };
  const results = {
    apply: { decision: 'apply', reason: 'You have run usability tests and redesigned billing flows, which is the core of this role. It is remote from India.', evidenceCoverage: 'enough', nextStep: { kind: 'lead_with', text: 'Lead with the billing workflow redesign and the usability tests you ran on it.' }, supportingItems: [{ topic: 'Usability testing', status: 'supported', postingExcerpt: 'Run usability tests on new account flows', profileEvidence: 'You ran usability tests on new prototypes.' }, { topic: 'Workflow design', status: 'transferable', postingExcerpt: 'own account management flows', profileEvidence: 'You redesigned billing workflows used by 40k customers.' }], itemsToReview: [], unanswered: [], postingConcern: null },
    check_first: { decision: 'check_first', reason: 'Your design work fits the role, but the posting only says "Remote" and you can work remotely from India only.', evidenceCoverage: 'limited', nextStep: { kind: 'ask_recruiter', text: 'Can this Product Designer role be done remotely from India?' }, supportingItems: [{ topic: 'Usability testing', status: 'supported', postingExcerpt: 'Run usability tests on new account flows', profileEvidence: 'You ran usability tests on new prototypes.' }], itemsToReview: [{ topic: 'Remote work from India', status: 'unverified', postingExcerpt: 'Remote', profileEvidence: 'You can work remotely from India only.' }], unanswered: ['Countries eligible for remote work'], postingConcern: null },
    skip: { decision: 'skip', reason: 'The posted base pay tops out at ₹18 lakh a year, below your ₹25 lakh minimum.', evidenceCoverage: 'enough', nextStep: { kind: 'move_on', text: 'Look for design roles whose posted base pay reaches ₹25 lakh a year.' }, supportingItems: [{ topic: 'Usability testing', status: 'supported', postingExcerpt: 'Run usability tests', profileEvidence: 'You ran usability tests on new prototypes.' }], itemsToReview: [{ topic: 'Minimum base pay', status: 'confirmed_blocker', postingExcerpt: 'Base salary ₹12–18 lakh per year', profileEvidence: 'Your minimum base pay is ₹25 lakh a year.' }], unanswered: [], postingConcern: { kind: 'upfront_payment', note: 'The posting asks for a ₹5,000 "training kit" fee before joining.', postingExcerpt: 'refundable training kit fee of ₹5,000', verify: "Confirm on the company's official careers site; real employers don't charge to hire." } },
  };
  const verdict = params.get('verdict');
  window.chrome = {
    runtime: {
      getManifest: () => ({ version: '3.0.0' }),
      getURL: (path) => '/extension/' + path,
      sendMessage: async (message) => {
        if (message.type === 'check') {
          if (params.get('hang')) return new Promise(() => {});
          if (params.get('error')) return { ok: false, code: params.get('error'), error: 'The check came back incomplete.' };
          return { ok: true, result: { fit: results[verdict || 'apply'], checkedAt: Date.now(), cached: false } };
        }
        if (message.type === 'health') return { ok: true, result: { ok: true, providers: { claude: true, codex: true } } };
        return { ok: true, result: null };
      },
      id: 'preview',
      onMessage: { addListener() {} },
    },
    storage: {
      local: { get: async (keys) => { if (keys === null) return { ...storage }; const list = Array.isArray(keys) ? keys : [keys]; return Object.fromEntries(list.filter((key) => key in storage).map((key) => [key, storage[key]])); }, set: async (values) => Object.assign(storage, values), remove: async (keys) => { for (const key of [].concat(keys)) delete storage[key]; }, clear: async () => {} },
      session: { get: async () => ({}), set: async () => {}, remove: async () => {}, clear: async () => {} },
      onChanged: { addListener() {} },
    },
    tabs: {
      query: async () => (params.get('linkedin') ? [{ id: 1, url: 'https://www.linkedin.com/jobs/search-results/?currentJobId=1' }] : [{ id: 1, url: 'https://example.com/' }]),
      sendMessage: async () => ({ onJobs: true, stats: params.get('linkedin') === 'none' ? { hidden: 0, viewed: 0, applied: 0, promoted: 0, visible: 25 } : { hidden: 14, viewed: 11, applied: 3, promoted: 0, visible: 11 },
        job: params.get('nojob') ? null : { title: 'Senior Product Designer', company: 'Acme Accounts', description: 'x'.repeat(300) }, jobStatus: params.get('nojob') ? 'none' : 'ready' }),
      onActivated: { addListener() {} }, onUpdated: { addListener() {} },
    },
    permissions: { contains: async () => true, request: async () => true },
  };
})();
