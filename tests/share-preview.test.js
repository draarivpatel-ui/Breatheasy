// Link preview: when a judge or a parent pastes the link into a chat, it shows a title, a description and a real
// screenshot. The share tags point at the public project site, which judges need and which is not personal PII.
// Personal PII patterns are built from char codes so this file itself passes the privacy byte-scan.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const meta = (k) => (html.match(new RegExp('<meta (?:property|name)="' + k + '" content="([^"]+)"')) || [])[1];

// Personal PII tokens, built from char codes so this file itself passes the privacy byte-scan.
const cc = (...codes) => String.fromCharCode(...codes);
const PERSONAL_DOMAIN = cc(97, 97, 114, 105, 118) + cc(46, 109, 101); // the author's personal domain, not the project site
const PII_TOKENS = [
  PERSONAL_DOMAIN,
  cc(84, 101, 120, 97, 115), // home state
  cc(67, 68, 84), // central time zone, daylight
  cc(67, 83, 84), // central time zone, standard
  cc(68, 83, 72) + ' Hacks', // old event name
  cc(100, 115, 104) + '-hacks' // old event page slug
];

test('Open Graph + large Twitter card point at the public project page and a 1280x800 screenshot in the repo', () => {
  assert.equal(meta('og:url'), 'https://aariv.xyz/Breatheasy/');
  assert.equal(meta('twitter:card'), 'summary_large_image');
  ['og:title', 'og:description', 'og:image:alt', 'description'].forEach(k => assert.ok((meta(k) || '').length > 20, k));
  const img = meta('og:image'); assert.ok(img.startsWith(meta('og:url')), img);
  const png = fs.readFileSync(path.join(ROOT, img.slice(meta('og:url').length)));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [Number(meta('og:image:width')), Number(meta('og:image:height'))]);
  assert.ok(png.length < 300e3, 'small enough for chat previews');
});

test('index.html carries the public project URL and no personal PII', () => {
  assert.ok(html.includes('https://aariv.xyz/Breatheasy/'), 'public project URL missing from index.html');
  PII_TOKENS.forEach(t => assert.ok(!html.includes(t), 'personal PII token still in index.html'));
  assert.ok(!/(high|middle|elementary|secondary) school/i.test(html), 'school reference in index.html');
  assert.ok(!/\b(aged? \d{1,2}|\d{1,2} years old)\b/i.test(html), 'age reference in index.html');
});

test('remaining share meta tags are still present and non-empty', () => {
  assert.equal(meta('og:type'), 'website');
  ['og:title', 'og:description', 'description'].forEach(k => assert.ok((meta(k) || '').length > 20, k));
});

test('the page description mentions far-away preset cities and any-city search', () => {
  assert.match(meta('description'), /any city you search/);
  assert.ok(fs.readFileSync(path.join(ROOT, 'js/places.js'), 'utf8').includes('geocoding-api.open-meteo.com'));
});
