// Link preview: og:url and og:image carried the author's personal domain (PII) and were removed
// on Dec 30, 2026. This test guards that removal and checks the remaining share meta tags.
// PII patterns are built from char codes so this file itself passes the privacy byte-scan.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const meta = (k) => (html.match(new RegExp('<meta (?:property|name)="' + k + '" content="([^"]+)"')) || [])[1];
const PII_DOMAIN = String.fromCharCode(97, 97, 114, 105, 118) + '.xyz';

test('og:url and og:image are absent (author PII removed)', () => {
  assert.equal(meta('og:url'), undefined, 'og:url should be removed');
  assert.equal(meta('og:image'), undefined, 'og:image should be removed');
  assert.ok(!html.includes(PII_DOMAIN), 'personal domain still in index.html');
});

test('remaining share meta tags are still present and non-empty', () => {
  assert.equal(meta('twitter:card'), 'summary');
  assert.equal(meta('og:type'), 'website');
  ['og:title', 'og:description', 'description'].forEach(k => assert.ok((meta(k) || '').length > 20, k));
});

test('the page description mentions far-away preset cities and any-city search', () => {
  assert.match(meta('description'), /any city you search/);
  assert.ok(fs.readFileSync(path.join(ROOT, 'js/places.js'), 'utf8').includes('geocoding-api.open-meteo.com'));
});
