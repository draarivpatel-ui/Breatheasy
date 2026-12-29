// store.js peakFlowPM passthrough + workbench i18n placeholder parity.
const test = require('node:test'); const assert = require('node:assert/strict');
const ST = require('../js/store.js');
const I = require('../js/i18n.js');

test('peakFlowPM survives the entry sanitizer as a number', () => {
  const s = ST.sanitize({
    lang: 'en', place: 'denver', plan: {}, entries: [{
      date: '2026-11-20', zone: 'yellow', peakFlow: 300, peakFlowPM: 280
    }]
  }, 'en', ['denver']);
  assert.equal(s.entries[0].peakFlowPM, 280);
});
test('peakFlowPM: non-number values become null (store is strict-type)', () => {
  const s = ST.sanitize({
    lang: 'en', place: 'denver', plan: {}, entries: [
      { date: '2026-11-20', zone: 'green', peakFlowPM: '310' },
      { date: '2026-11-21', zone: 'green', peakFlowPM: 'abc' },
      { date: '2026-11-22', zone: 'green', peakFlowPM: NaN },
      { date: '2026-11-23', zone: 'green', peakFlowPM: Infinity }
    ]
  }, 'en', ['denver']);
  assert.equal(s.entries[0].peakFlowPM, null);
  assert.equal(s.entries[1].peakFlowPM, null);
  assert.equal(s.entries[2].peakFlowPM, null);
  assert.equal(s.entries[3].peakFlowPM, null);
});
test('peakFlowPM: missing key stays absent-ish (null), not NaN', () => {
  const s = ST.sanitize({
    lang: 'en', place: 'denver', plan: {}, entries: [{ date: '2026-11-20', zone: 'green' }]
  }, 'en', ['denver']);
  const e = s.entries[0];
  assert.ok(e.peakFlowPM === null || e.peakFlowPM === undefined);
});
test('peakFlowPM: out-of-range values still pass through (form clamps, store keeps)', () => {
  // the store only type-checks; range enforcement lives in the form + PEF.isReading
  const s = ST.sanitize({
    lang: 'en', place: 'denver', plan: {}, entries: [{ date: '2026-11-20', zone: 'green', peakFlowPM: 2000 }]
  }, 'en', ['denver']);
  assert.equal(s.entries[0].peakFlowPM, 2000);
});

/* i18n placeholders the workbench actually uses */
const PH = { wb_diurnal: ['v'], trend_stats: ['mean', 'min', 'max', 'g', 'y', 'r'],
  trend_diurnal: ['v'], trend_var_days: ['n'], trig_baseline: ['b'],
  ex_done: ['name'], ex_copy_fail: ['url'] };
Object.keys(PH).forEach(k => {
  test('i18n ' + k + ' fills its placeholders in both languages', () => {
    ['en', 'es'].forEach(lang => {
      const params = {}; PH[k].forEach(p => { params[p] = '7'; });
      const out = I.t(lang, k, params);
      assert.ok(!/\{\w+\}/.test(out), lang + ' ' + k + ' left ' + out);
      assert.ok(out.includes('7'), lang + ' ' + k + ' dropped the value: ' + out);
    });
  });
});
test('workbench strings never inject raw HTML markers', () => {
  ['wb_need_best', 'trend_empty', 'trig_baseline_zero', 'st_note', 'trend_note', 'trig_note', 'ex_note'].forEach(k => {
    ['en', 'es'].forEach(lang => {
      assert.ok(!/<[a-z]+>/i.test(I.t(lang, k)), lang + ' ' + k);
    });
  });
});
