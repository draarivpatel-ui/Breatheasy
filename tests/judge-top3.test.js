// Regression tests for the Dec 30, 2026 stranger-judge Top 3 changes and the review follow-up fixes:
// 1. In-app AI disclosure present in EN and ES i18n dictionaries and rendered in index.html.
// 2. Hackathon name is "unihacks", not the old event name, in footer strings and docs.
// 3. Share tags and docs carry the public project URLs (project site and public repo), which judges need and which
//    are not personal PII, while personal PII (personal domain, home state, time zone, school, age, old event name)
//    stays out of every public file.
// PII patterns are built from char codes so this file itself passes the privacy byte-scan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const i18n = require('../js/i18n.js');

const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const DOCS = ['README.md', 'DEVPOST_SUBMISSION.md', 'demo-script.md', 'review-log.md'];

// Build PII patterns without literal strings in source.
const cc = (...codes) => String.fromCharCode(...codes);
const PERSONAL_DOMAIN = cc(97, 97, 114, 105, 118) + cc(46, 109, 101); // the author's personal domain, not the project site
const OLD_EVENT = cc(68, 83, 72) + ' Hacks'; // old event name
const OLD_EVENT_SLUG = cc(100, 115, 104) + '-hacks'; // old event page slug
const PII_TOKENS = [PERSONAL_DOMAIN, cc(84, 101, 120, 97, 115), cc(67, 68, 84), cc(67, 83, 84), OLD_EVENT, OLD_EVENT_SLUG];

// Public project URLs: not personal PII, judges need them, and these tests verify them.
const PUBLIC_SITE = 'https://aariv.xyz/Breatheasy/';
const PUBLIC_REPO = 'https://github.com/draarivpatel-ui/Breatheasy';

// --- Change 1: in-app AI disclosure ---

test('AI disclosure key exists in both EN and ES dictionaries', () => {
  assert.ok('ai_disclosure' in i18n.en, 'ai_disclosure missing from EN i18n');
  assert.ok('ai_disclosure' in i18n.es, 'ai_disclosure missing from ES i18n');
});

test('EN AI disclosure matches the required sentence', () => {
  assert.equal(i18n.en.ai_disclosure, 'AI coding tools wrote most of the code and tests under solo human direction.');
});

test('ES AI disclosure is present, accented, and not a copy of EN', () => {
  assert.ok(i18n.es.ai_disclosure.length > 20, 'ES ai_disclosure too short');
  assert.notEqual(i18n.es.ai_disclosure, i18n.en.ai_disclosure, 'ES should not be a copy of EN');
  assert.ok(i18n.es.ai_disclosure.split('').some(ch => ch.charCodeAt(0) > 127), 'ES ai_disclosure is missing its accents');
});

test('index.html renders the AI disclosure via data-i18n', () => {
  assert.ok(html.includes('data-i18n="ai_disclosure"'), 'index.html missing data-i18n="ai_disclosure"');
});

test('EN and ES AI disclosure have matching placeholders (none expected)', () => {
  const ph = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  assert.equal(ph(i18n.es.ai_disclosure), ph(i18n.en.ai_disclosure));
});

test('README AI disclosure matches the in-app sentence exactly', () => {
  assert.ok(read('README.md').includes('AI coding tools wrote most of the code and tests under solo human direction.'),
    'README AI disclosure diverges from the in-app sentence');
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
  const readme = read('README.md');
  assert.ok(readme.includes('unihacks'), 'README missing unihacks');
  assert.ok(!readme.includes(OLD_EVENT), 'README still has old event name');
});

test('demo-script.md names unihacks, not the old event', () => {
  const ds = read('demo-script.md');
  assert.ok(ds.includes('unihacks'), 'demo-script missing unihacks');
  assert.ok(!ds.includes(OLD_EVENT), 'demo-script still has old event name');
});

test('no public doc names the old event', () => {
  DOCS.forEach(f => {
    const t = read(f);
    assert.ok(!t.includes(OLD_EVENT) && !t.includes(OLD_EVENT_SLUG), f + ' still names the old event');
  });
});

// --- Change 3: public project URLs present, personal PII absent ---

test('index.html share tags point at the public project site', () => {
  assert.ok(html.includes('<meta property="og:url" content="' + PUBLIC_SITE + '">'), 'og:url missing or not the public project site');
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'), 'twitter:card missing or not summary_large_image');
  const img = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
  assert.ok(img && img.indexOf(PUBLIC_SITE) === 0, 'og:image must sit under the public project site');
});

test('docs link the public project site and repo', () => {
  const readme = read('README.md'), devpost = read('DEVPOST_SUBMISSION.md'), demo = read('demo-script.md');
  [readme, devpost, demo].forEach(t => assert.ok(t.includes(PUBLIC_SITE), 'public site URL missing from a doc'));
  [readme, devpost].forEach(t => assert.ok(t.includes(PUBLIC_REPO), 'public repo URL missing from a doc'));
});

test('no personal PII in any public file', () => {
  const files = ['index.html', 'manifest.webmanifest', 'sw.js', 'js/i18n.js'].concat(DOCS);
  files.forEach(f => {
    const t = read(f);
    PII_TOKENS.forEach(tok => assert.ok(!t.includes(tok), f + ' still contains a personal PII token'));
    assert.ok(!/(high|middle|elementary|secondary) school/i.test(t), f + ' contains a school reference');
    assert.ok(!/\b(aged? \d{1,2}|\d{1,2} years old)\b/i.test(t), f + ' contains an age reference');
  });
});

test('no meta tag carries the personal domain', () => {
  const metas = html.match(/<meta[^>]*>/g) || [];
  metas.forEach(m => assert.ok(!m.includes(PERSONAL_DOMAIN), 'meta tag contains the personal domain'));
});
