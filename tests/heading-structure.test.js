// Regression test for the e2e "one h1 + an h2 per section" invariant.
// Mirrors tests/e2e.py: pg.locator('h1').count() == 1
//   and pg.locator('main section > h2, main section .section-head > h2').count() == 7
// Catches heading-structure regressions locally via `npm test` (no browser needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const d = new JSDOM(html).window.document;

test('exactly one h1 on the page', () => {
  assert.equal(d.querySelectorAll('h1').length, 1, 'expected exactly 1 h1');
});

test('exactly 7 h2 matching "main section > h2, main section .section-head > h2"', () => {
  // Same selector the Playwright e2e uses. h2 inside a non-.section-head wrapper
  // div (e.g. .judge-copy, .onboard-head) does NOT match, by design.
  const matching = d.querySelectorAll('main section > h2, main section .section-head > h2');
  assert.equal(matching.length, 7, 'expected 7 matching h2, got ' + matching.length);
});

test('every nav-target section has its h2 as a direct child or inside .section-head', () => {
  const navIds = ['today', 'checkin', 'plan', 'insights', 'workbench', 'verify', 'about'];
  navIds.forEach(id => {
    const sec = d.getElementById(id);
    assert.ok(sec, 'missing section #' + id);
    assert.equal(sec.tagName, 'SECTION', '#' + id + ' is not a <section>');
    const direct = sec.querySelector(':scope > h2');
    const inHead = sec.querySelector(':scope > .section-head > h2');
    assert.ok(direct || inHead, '#' + id + ' has no h2 as direct child or in .section-head');
  });
});

test('supplementary sections (judge-demo, onboarding) keep h2 inside a wrapper div', () => {
  ['judge-demo', 'onboarding'].forEach(id => {
    const sec = d.getElementById(id);
    assert.ok(sec, 'missing section #' + id);
    const direct = sec.querySelector(':scope > h2');
    assert.equal(direct, null, '#' + id + ' h2 must NOT be a direct child (would break the e2e count)');
    const h2 = sec.querySelector('h2');
    assert.ok(h2, '#' + id + ' has no h2 at all');
    assert.ok(h2.parentElement !== sec, '#' + id + ' h2 parent is the section itself');
  });
});
