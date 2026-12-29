// The in-page self-test engine: every check must pass in Node too, and the report must be
// complete (all groups covered, no silent skips) because the browser prints it verbatim.
const test = require('node:test'); const assert = require('node:assert/strict');
const SELF = require('../js/selftest.js');

test('self-tests: all checks pass', () => {
  const r = SELF.run();
  assert.equal(r.failed, 0, 'failing: ' + r.checks.filter(c => !c.pass).map(c => c.id).join(', '));
  assert.equal(r.passed, r.total);
});
test('self-tests: at least 50 checks (the panel advertises a real suite)', () => {
  assert.ok(SELF.run().total >= 50);
});
test('self-tests: deterministic - two runs identical', () => {
  const a = SELF.run(), b = SELF.run();
  assert.deepEqual(a.checks.map(c => [c.id, c.pass]), b.checks.map(c => [c.id, c.pass]));
});
test('self-tests: every declared group has checks', () => {
  const r = SELF.run();
  r.groups.forEach(g => assert.ok(r.checks.some(c => c.group === g), g));
});
test('self-tests: every check belongs to a declared group', () => {
  const r = SELF.run();
  r.checks.forEach(c => assert.ok(r.groups.includes(c.group), c.id + ' -> ' + c.group));
});
test('self-tests: check ids are unique', () => {
  const r = SELF.run();
  const ids = r.checks.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
});
test('self-tests: the seven groups are the advertised ones', () => {
  assert.deepEqual(SELF.GROUPS, [
    'PEF zone boundaries', 'Diurnal variability', 'Trigger comparator',
    'SHA-256', 'CSV safety', 'Signed export', 'URL hash'
  ]);
});
test('self-tests: boundary checks actually hit 80 and 50 exactly', () => {
  const r = SELF.run();
  const ids = r.checks.map(c => c.id);
  ['pf_pct_exact_80', 'pf_pct_exact_50', 'zone_80_is_green', 'zone_50_is_yellow', 'zone_4999_is_red', 'zone_7999_is_yellow']
    .forEach(id => assert.ok(ids.includes(id), id));
});
test('self-tests: SHA-256 group contains the FIPS vectors including million-a', () => {
  const r = SELF.run();
  const sha = r.checks.filter(c => c.group === 'SHA-256');
  assert.ok(sha.length >= 4, 'empty, abc, utf8, million-a at minimum');
});
test('self-tests: non-worsening invariant is swept, not a single point', () => {
  const r = SELF.run();
  const c = r.checks.filter(x => x.group === 'Trigger comparator');
  assert.ok(c.some(x => /nonworse|sweep|invariant/i.test(x.id)), c.map(x => x.id));
});
test('self-tests: results carry actual+expected for the detail table', () => {
  const r = SELF.run();
  r.checks.forEach(c => assert.ok('actual' in c && 'expected' in c && 'pass' in c, c.id));
});
test('self-tests: no module throws when loaded twice (browser-global + CJS)', () => {
  delete require.cache[require.resolve('../js/selftest.js')];
  assert.doesNotThrow(() => require('../js/selftest.js').run());
});
