// Fake chrome.* APIs so the side panel can be rendered as a normal page for screenshots (never shipped).
(() => {
  const params = new URLSearchParams(location.search);
  const sampleProfile = { revision: 1, fileName: 'priya-resume.pdf', resumeText: 'Product Designer at Ledgerly, 2021–now. Redesigned billing workflows used by 40k customers. Ran usability tests on new prototypes.', preferences: params.get('prefs') ? { where: 'Remote in India', minimumPay: '₹25 lakh a year base', dealBreakers: '' } : {} };
  const storage = {};
  if (params.get('profile')) storage.profile = sampleProfile;
  storage.settings = { connection: { mode: params.get('mode') || 'none', anthropicModel: 'claude-sonnet-5-5', openaiModel: '', localProvider: 'claude', localModel: '', pairingCode: '' }, hideViewed: true, hideApplied: true, hidePromoted: false,
    ...(params.get('filters') ? { onlyLocations: ['Bengaluru', 'Chennai', 'Hyderabad'], hideLocations: ['Pune'], keepRemote: true, hideCompanies: ['Crossover'], hideTitles: ['Java', 'Intern'] } : {}) };
  const results = {
    apply: {
      decision: 'apply', headline: 'Your billing redesign and usability testing match the core work',
      reason: 'You have run usability tests and redesigned billing flows used by 40k customers, which is most of this role. The job is remote within India.',
      facts: { location: 'India', workMode: 'remote', hours: null, pay: null, experienceAsked: '4+ years', level: 'senior', employmentType: 'Full-time' },
      matches: [
        { requirement: 'Usability testing', evidence: 'You ran usability tests on new prototypes.', postingQuote: 'Run usability tests on new account flows', resumeQuote: 'Ran usability tests on new prototypes.' },
        { requirement: 'Workflow design', evidence: 'You redesigned billing workflows used by 40k customers.', postingQuote: 'own account management flows', resumeQuote: 'Redesigned billing workflows used by 40k customers.' },
      ],
      gaps: [{ requirement: 'Figma prototyping', severity: 'nice_to_have', detail: "Your résumé doesn't name a design tool.", postingQuote: 'Figma is a plus', resumeQuote: null }],
      unclear: null, nextStep: 'Lead with the billing workflow redesign and the usability tests you ran on it.', postingConcern: null,
    },
    long_shot: {
      decision: 'long_shot', headline: 'The work fits, but they ask for 8+ years and you show about 5',
      reason: 'Your design work covers the core of this role, but the posting asks for 8+ years of product design and your résumé shows about 5.',
      facts: { location: 'Bengaluru', workMode: 'hybrid', hours: null, pay: '4M INR/yr - 6M INR/yr', experienceAsked: '8+ years', level: 'lead', employmentType: 'Full-time' },
      matches: [{ requirement: 'Usability testing', evidence: 'You ran usability tests on new prototypes.', postingQuote: 'Run usability tests on new account flows', resumeQuote: 'Ran usability tests on new prototypes.' }],
      gaps: [{ requirement: '8+ years of product design', severity: 'stretch', detail: 'Your résumé shows about 5 years, from 2021.', postingQuote: '8+ years of product design experience', resumeQuote: 'Product Designer at Ledgerly, 2021–now.' }],
      unclear: 'Doesn\'t say whether the 8+ years is strict.', nextStep: 'Lead with the billing redesign: it is the closest match to the lead work.', postingConcern: null,
    },
    skip: {
      decision: 'skip', headline: 'Posted pay tops out below your ₹25 lakh minimum',
      reason: 'The posted base pay tops out at ₹18 lakh a year, below your ₹25 lakh minimum.',
      facts: { location: 'India', workMode: 'remote', hours: null, pay: '₹12–18 lakh per year', experienceAsked: '3+ years', level: 'mid', employmentType: 'Full-time' },
      matches: [{ requirement: 'Usability testing', evidence: 'You ran usability tests on new prototypes.', postingQuote: 'Run usability tests', resumeQuote: null }],
      gaps: [{ requirement: 'Minimum base pay', severity: 'dealbreaker', detail: 'Your minimum base pay is ₹25 lakh a year.', postingQuote: 'Base salary ₹12–18 lakh per year', resumeQuote: '₹25 lakh a year base' }],
      unclear: null, nextStep: 'Look for design roles whose posted base pay reaches ₹25 lakh a year.',
      postingConcern: { kind: 'upfront_payment', note: 'The posting asks for a ₹5,000 "training kit" fee before joining.', postingQuote: 'refundable training kit fee of ₹5,000', verify: "Confirm on the company's official careers site; real employers don't charge to hire." },
    },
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
      sendMessage: async () => ({ onJobs: true, stats: params.get('linkedin') === 'none' ? { hidden: 0, viewed: 0, applied: 0, promoted: 0, visible: 25 } : params.get('filters') ? { hidden: 19, viewed: 11, applied: 3, promoted: 0, location: 4, company: 1, title: 0, visible: 6 } : { hidden: 14, viewed: 11, applied: 3, promoted: 0, visible: 11 },
        job: params.get('nojob') ? null : { title: 'Senior Product Designer', company: 'Acme Accounts', description: 'x'.repeat(300) }, jobStatus: params.get('nojob') ? 'none' : 'ready',
        pageOptions: { locations: ['Mumbai', 'Mumbai Metropolitan Region', 'Navi Mumbai', 'Kurla'], companies: ['Axis My India', 'IDFC FIRST Bank', 'JPMorganChase', 'mCaffeine'] } }),
      onActivated: { addListener() {} }, onUpdated: { addListener() {} },
    },
    permissions: { contains: async () => true, request: async () => true },
  };
})();
