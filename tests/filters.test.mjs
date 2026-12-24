import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../extension/filters.js';

const { locationAllowed, containsWords, parseList } = globalThis.fosFilters;
const southCities = { onlyLocations: 'Bengaluru, Chennai, Hyderabad', keepRemote: true };

// Location strings copied from LinkedIn job cards and job pages (December 2026).
test('every LinkedIn spelling of a chosen city stays visible', () => {
  for (const location of ['Bengaluru', 'Bengaluru (On-site)', 'Bengaluru East (On-site)', 'Bangalore Urban (On-site)', 'Greater Bengaluru Area (On-site)',
    'Bengaluru, Karnataka, India', 'Chennai (Hybrid)', 'Greater Chennai Area (Hybrid)', 'Chennai, Tamil Nadu, India', 'Hyderabad', 'Greater Hyderabad Area', 'Bengalūru']) {
    assert.equal(locationAllowed(location, southCities), true, location);
  }
});

test('other cities are hidden', () => {
  for (const location of ['Mumbai (On-site)', 'Pune', 'Mumbai, Maharashtra, India', 'Gurugram (Hybrid)', 'Noida, Uttar Pradesh, India']) {
    assert.equal(locationAllowed(location, southCities), false, location);
  }
});

test('a location that names no city stays visible', () => {
  for (const location of ['India', 'India (On-site)', 'Karnataka, India (On-site)', '']) assert.equal(locationAllowed(location, southCities), true, location);
});

test('remote jobs follow the keep-remote switch', () => {
  assert.equal(locationAllowed('Mumbai (Remote)', southCities), true);
  assert.equal(locationAllowed('Mumbai (Remote)', { ...southCities, keepRemote: false }), false);
  assert.equal(locationAllowed('Bangalore Urban (Remote)', { ...southCities, keepRemote: false }), true);
});

test('other names for a city match in both directions', () => {
  assert.equal(locationAllowed('Bengaluru (On-site)', { onlyLocations: 'Bangalore', keepRemote: true }), true);
  assert.equal(locationAllowed('Gurgaon', { onlyLocations: 'gurugram', keepRemote: true }), true);
});

test('lists work saved as arrays (chips) and as older comma-separated text', () => {
  assert.equal(locationAllowed('Chennai (Hybrid)', { onlyLocations: ['Bengaluru', 'Chennai'], keepRemote: true }), true);
  assert.equal(locationAllowed('Pune', { onlyLocations: ['Bengaluru', 'Chennai'], keepRemote: true }), false);
  assert.equal(containsWords('Acme, Inc.', parseList(['Acme, Inc.'])), true);
  assert.equal(containsWords('Initech Inc.', parseList(['Acme, Inc.'])), false); // a comma inside one entry stays one entry
});

test('no chosen cities means no location filtering', () => {
  assert.equal(locationAllowed('Mumbai (On-site)', { onlyLocations: ' , ', keepRemote: false }), true);
});

test('hidden cities are hidden in every spelling, everything else stays', () => {
  const skipNorth = { hideLocations: ['Gurgaon', 'Noida'], keepRemote: true };
  for (const location of ['Gurugram (Hybrid)', 'Gurgaon, Haryana, India', 'Noida, Uttar Pradesh, India', 'Greater Noida (On-site)']) {
    assert.equal(locationAllowed(location, skipNorth), false, location);
  }
  for (const location of ['Bengaluru (On-site)', 'Pune', 'India', 'Haryana, India', '']) assert.equal(locationAllowed(location, skipNorth), true, location);
});

test('remote jobs in a hidden city follow the keep-remote switch', () => {
  assert.equal(locationAllowed('Pune (Remote)', { hideLocations: ['Pune'], keepRemote: true }), true);
  assert.equal(locationAllowed('Pune (Remote)', { hideLocations: ['Pune'], keepRemote: false }), false);
});

test('both lists together: a city must be chosen and not hidden', () => {
  const both = { ...southCities, hideLocations: ['Hyderabad'] };
  assert.equal(locationAllowed('Chennai (Hybrid)', both), true);
  assert.equal(locationAllowed('Mumbai (On-site)', both), false);
  assert.equal(locationAllowed('Hyderabad (On-site)', both), false); // on both lists: hiding wins
});

test('company and title blocklists match whole words only', () => {
  const titleWords = parseList('Java, Intern');
  assert.equal(containsWords('Senior Java Developer', titleWords), true);
  assert.equal(containsWords('Software Engineering Intern', titleWords), true);
  assert.equal(containsWords('JavaScript Engineer', titleWords), false);
  assert.equal(containsWords('Internal Tools Engineer', titleWords), false);
  assert.equal(containsWords('Turing.com', parseList('Turing')), true);
  assert.equal(containsWords('Turingo Labs', parseList('Turing')), false);
  assert.equal(containsWords('Tata Consultancy Services', parseList('tata consultancy services')), true);
});
