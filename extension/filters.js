// Text filters for LinkedIn job cards: location allowlist and blocklist, company and title blocklists.
// Classic script (content scripts can't import modules); tests import it and read globalThis.fosFilters.
(() => {
  function normalizeText(text) {
    return String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  // Whole-word containment: "java" matches "Senior Java Developer" but not "JavaScript Engineer".
  function containsWords(text, words) {
    const haystack = ` ${normalizeText(text)} `;
    return words.some((word) => haystack.includes(` ${word} `));
  }

  // Filter lists are saved as arrays; a comma-separated string (older settings) works too.
  function parseList(value) {
    return (Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]/)).map(normalizeText).filter(Boolean);
  }

  // Other names LinkedIn and posters use for the same city. ponytail: short list, extend when users report misses.
  const placeAliases = [
    ['bengaluru', 'bangalore'], ['mumbai', 'bombay'], ['chennai', 'madras'], ['kolkata', 'calcutta'],
    ['gurugram', 'gurgaon'], ['hyderabad', 'secunderabad'], ['thiruvananthapuram', 'trivandrum'], ['kochi', 'cochin'],
    ['pune', 'poona'], ['mysuru', 'mysore'], ['mangaluru', 'mangalore'], ['visakhapatnam', 'vizag'],
    ['vadodara', 'baroda'], ['puducherry', 'pondicherry'], ['new york', 'nyc'],
  ];

  function placeNames(places) {
    const names = new Set();
    for (const place of parseList(places)) {
      names.add(place);
      for (const group of placeAliases) if (group.includes(place)) group.forEach((name) => names.add(name));
    }
    return [...names];
  }

  let countries;
  function isCountry(text) {
    if (!countries) {
      countries = new Set();
      const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
      for (let first = 65; first <= 90; first++) {
        for (let second = 65; second <= 90; second++) {
          const code = String.fromCharCode(first, second);
          const name = regionNames.of(code);
          if (name && name !== code) countries.add(normalizeText(name));
        }
      }
    }
    return countries.has(normalizeText(text));
  }

  const workplaceSuffix = /\((?:on-site|onsite|hybrid|remote)\)/i;

  // True when a job card's location may stay visible under the user's location allowlist and blocklist.
  // A city on both lists is hidden.
  function locationAllowed(location, { onlyLocations, hideLocations, keepRemote }) {
    const allowedNames = placeNames(onlyLocations);
    const hiddenNames = placeNames(hideLocations);
    if ((!allowedNames.length && !hiddenNames.length) || !location) return true;
    if (keepRemote && /\(remote\)|^remote$/i.test(location.trim())) return true;
    const place = location.replace(workplaceSuffix, '');
    if (containsWords(place, hiddenNames)) return false;
    if (!allowedNames.length || containsWords(place, allowedNames)) return true;
    // "India" or "Karnataka, India" names no city, so we can't tell: keep it.
    const parts = place.split(',').map((part) => part.trim()).filter(Boolean);
    return parts.length <= 2 && isCountry(parts.at(-1) || '');
  }

  // LinkedIn status and metadata lines that can sit where a location would. Anything matching isn't a location.
  const notLocation = /\d|\b(?:viewed|promoted|applied|apply|applicants?|actively|reviewing|connections?|alumni|hiring|verified|responses?)\b/i;

  // Title, company and location from a job card row: the first three text paragraphs, ignoring "•"/"·" separators.
  function cardFields(row) {
    const lines = [...row.querySelectorAll('p')].map((paragraph) => paragraph.textContent.trim().replace(/\s+/g, ' '))
      .filter((line) => line && !/^[·•]$/.test(line));
    if (lines.length < 2) return {};
    const location = lines[2] && lines[2].length <= 80 && !notLocation.test(lines[2]) ? lines[2] : '';
    return { title: lines[0], company: lines[1], location };
  }

  globalThis.fosFilters = { normalizeText, containsWords, parseList, locationAllowed, cardFields };
})();
