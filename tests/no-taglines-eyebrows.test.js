// Stranger-judge polish (Dec 29): no taglines under titles, no eyebrow labels above titles.
// A tagline is a <p> directly following an h1/h2/h3 that restates the heading's message.
// An eyebrow label is small uppercase letter-spaced text positioned above a heading.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const i18n = require('../js/i18n.js');

test('no element with class "tagline" exists in the HTML', () => {
  assert.ok(!html.includes('class="tagline"'), 'found class="tagline" in index.html');
  assert.ok(!html.includes("class='tagline'"), "found class='tagline' in index.html");
});

test('no data-i18n key named "tagline" exists', () => {
  assert.ok(!html.includes('data-i18n="tagline"'), 'found data-i18n="tagline" in index.html');
  assert.ok(!('tagline' in i18n.en), 'tagline key still in EN i18n');
  assert.ok(!('tagline' in i18n.es), 'tagline key still in ES i18n');
});

test('no .tagline rule exists in the stylesheet', () => {
  assert.ok(!/\.tagline\b/.test(css), 'found .tagline rule in styles.css');
});

test('no paragraph directly follows an h1, h2, or h3 as a tagline', () => {
  // Match <hN ...>...</hN> immediately followed by <p ...> (whitespace only between).
  const re = /<h[123][^>]*>[\s\S]*?<\/h[123]>\s*<p[\s>]/g;
  const matches = html.match(re) || [];
  // Allow <p> that are functional content inside cards (e.g. dynamic status regions
  // with an id, aria-live, or role). Flag only class-based tagline/lead/subtitle patterns.
  const suspicious = matches.filter(m =>
    /class="[^"]*(tagline|subtitle|eyebrow|kicker|overline|deck|lede)[^"]*"/.test(m)
  );
  assert.deepEqual(suspicious, [], 'tagline-style paragraph under a heading: ' + suspicious[0]);
});

test('no eyebrow-label styling: uppercase + letter-spacing on non-heading selectors', () => {
  // Find CSS rules that combine text-transform: uppercase with letter-spacing.
  const rules = css.match(/[^{}]+\{[^}]*text-transform:\s*uppercase[^}]*\}/g) || [];
  const eyebrow = rules.filter(r => /letter-spacing:\s*\.?\d/.test(r));
  // Headings themselves may carry letter-spacing; eyebrow labels are the concern.
  const nonHeading = eyebrow.filter(r => !/(^|,)\s*h[123]\b/.test(r.split('{')[0]));
  assert.deepEqual(nonHeading, [], 'eyebrow-style rule (uppercase + letter-spacing): ' + nonHeading[0]);
});
