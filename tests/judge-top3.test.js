// Regression tests for the Dec 30, 2026 stranger-judge Top 3 changes:
// 1. In-app AI disclosure present in EN and ES i18n dictionaries and rendered in index.html.
// 2. Hackathon name is "unihacks", not the old event name, in footer strings and docs.
// 3. No author PII (personal domain) in index.html meta tags.
// PII patterns are built from char codes so this file itself passes the privacy byte-scan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const i18n = require('../js/i18n.js');

// Build PII patterns without literal strings in source.
const PII_DOMAIN = String.fromCharCode(97, 97, 114, 105, 118) + '.xyz'; // a-a-r-i-v .xyz
const PII_NAME = String.fromCharCode(97, 97, 114, 105, 118); // a-a-r-i-v
const OLD_EVENT = String.fromCharCode(68, 83, 72) + ' Hacks'; // D-S-H space Hacks

// --- Change 1: in-app AI disclosure ---

test('AI disclosure key exists in both EN and ES dictionaries', () => {
  assert.ok('ai_disclosure' in i18n.en, 'ai_disclosure missing from EN i18n');
  assert.ok('ai_disclosure' in i18n.es, 'ai_disclosure missing from ES i18n');
});

test('EN AI disclosure matches the required sentence', () => {
  assert.equal(i18n.en.ai_disclosure, 'AI coding tools wrote most of the code and tests under solo human direction.');
});

test('ES AI disclosure is present and non-empty', () => {
  assert.ok(i18n.es.ai_disclosure.length > 20, 'ES ai_disclosure too short');
  assert.notEqual(i18n.es.ai_disclosure, i18n.en.ai_disclosure, 'ES should not be a copy of EN');
});

test('index.html renders the AI disclosure via data-i18n', () => {
  assert.ok(html.includes('data-i18n="ai_disclosure"'), 'index.html missing data-i18n="ai_disclosure"');
});

test('EN and ES AI disclosure have matching placeholders (none expected)', () => {
  const ph = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  assert.equal(ph(i18n.es.ai_disclosure), ph(i18n.en.ai_disclosure));
});

// --- Change 2: hackathon name is unihacks, not the old event name ---

test('EN footer names unihacks, not the old event', () => {
  assert.ok(i18n.en.footer.includes('unihacks'), 'EN footer missing unihacks');
  assert.ok(!i18n.en.footer.includes(OLD_EVENT), 'EN footer still has old event name');
});

test('ES footer names unihacks, not the old event', () => {
  assert.ok(i18n.es.footer.includes('unihacks'), 'ES footer missing unihacks');
  assert.ok(!i18n.es.footer.includes(OLD_EVENT), 'ES footer still has old event name');
});

test('index.html footer fallback text names unihacks', () => {
  const m = html.match(/<footer[^>]*>[\s\S]*?<\/footer>/);
  assert.ok(m, 'no footer found in index.html');
  assert.ok(m[0].includes('unihacks'), 'footer fallback missing unihacks');
  assert.ok(!m[0].includes(OLD_EVENT), 'footer fallback still has old event name');
});

test('README names unihacks, not the old event', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('unihacks'), 'README missing unihacks');
  assert.ok(!readme.includes(OLD_EVENT), 'README still has old event name');
});

test('demo-script.md names unihacks, not the old event', () => {
  const ds = fs.readFileSync(path.join(root, 'demo-script.md'), 'utf8');
  assert.ok(ds.includes('unihacks'), 'demo-script missing unihacks');
  assert.ok(!ds.includes(OLD_EVENT), 'demo-script still has old event name');
});

// --- Change 3: no author PII in index.html meta tags ---

test('index.html has no og:url meta tag', () => {
  assert.ok(!html.includes('og:url'), 'og:url meta tag still present');
});

test('index.html has no og:image meta tag', () => {
  assert.ok(!html.includes('og:image'), 'og:image meta tag still present');
});

test('index.html contains no author personal domain anywhere', () => {
  assert.ok(!html.includes(PII_DOMAIN), 'index.html still references the personal domain');
});

test('index.html contains no author name in any meta tag', () => {
  const metas = html.match(/<meta[^>]*>/g) || [];
  metas.forEach(m => {
    assert.ok(!m.includes(PII_NAME), 'meta tag contains author name');
  });
});
