// Stub of the chrome.* APIs so the popup can be previewed as a plain page (screenshots only).
window.chrome = {
  runtime: { getManifest: () => ({ version: '1.0.0' }), sendMessage: async () => ({ ok: true, body: { providers: { claude: true, codex: true }, hasProfileFile: false } }) },
  storage: { local: { get: async () => ({ settings: { hideViewed: true, hideApplied: true, hidePromoted: false, fitEnabled: true, provider: 'claude', model: '', pairingCode: '3f9c1a7e52b04d8e9a61', profile: 'Backend engineer, 5 years. Python, FastAPI, Postgres, AWS, RAG features…\n\n- Lives in Toronto, can work in Canada\n- Wants backend or AI roles at product startups' } }), set: async () => {} } },
  permissions: { request: async () => true },
};
