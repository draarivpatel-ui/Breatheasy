// Regression tests for the three stranger-judge Top 3 features:
// JSON data import (js/import.js), What-if scenario lab (js/whatif.js), onboarding checklist.
const test = require('node:test');
const assert = require('node:assert');
const IMP = require('../js/import.js');
const WI = require('../js/whatif.js');
const M = require('../js/model.js');
const D = require('../js/demo.js');
const I = require('../js/i18n.js');

/* ---------- js/import.js: JSON data import ---------- */

test('import: valid export round-trips plan and entries', () => {
  const exported = JSON.stringify({
    exportedAt: '2026-12-30T00:00:00.000Z',
    plan: { personalBest: 400, green: 'Daily med', yellow: 'Add med', red: 'Call doctor', beforeExercise: 'Inhaler', doctorPhone: '555-1234', triggers: ['ozone', 'pollen'] },
    entries: [
      { date: '2026-12-01', zone: 'green', peakFlow: 380, personalBest: 400, percent: 95, symptoms: [], aqiO3: 50, aqiPM25: 30, pollenLevel: 1, tempMaxF: 75, humidity: 40 },
      { date: '2026-12-02', zone: 'yellow', peakFlow: 280, personalBest: 400, percent: 70, symptoms: ['cough'], aqiO3: 120, aqiPM25: 40, pollenLevel: 2, tempMaxF: 85, humidity: 55 }
    ]
  });
  const r = IMP.parseImport(exported, 'en', ['denver', 'minneapolis', 'seattle']);
  assert.equal(r.ok, true);
  assert.equal(r.plan.personalBest, 400);
  assert.equal(r.plan.green, 'Daily med');
  assert.equal(r.entries.length, 2);
  assert.equal(r.entries[0].zone, 'green');
  assert.equal(r.entries[1].zone, 'yellow');
  assert.equal(r.dropped, 0);
});

test('import: rejects non-JSON text', () => {
  const r = IMP.parseImport('not json at all {{{', 'en', ['denver']);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'import_not_json');
});

test('import: rejects JSON that is not an object', () => {
  assert.equal(IMP.parseImport('"just a string"', 'en', ['denver']).error, 'import_not_object');
  assert.equal(IMP.parseImport('[1,2,3]', 'en', ['denver']).error, 'import_not_object');
  assert.equal(IMP.parseImport('null', 'en', ['denver']).error, 'import_not_object');
  assert.equal(IMP.parseImport('42', 'en', ['denver']).error, 'import_not_object');
});

test('import: rejects JSON without plan or entries', () => {
  const r = IMP.parseImport(JSON.stringify({ foo: 'bar' }), 'en', ['denver']);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'import_not_export');
});

test('import: accepts bare {plan, entries} without exportedAt', () => {
  const r = IMP.parseImport(JSON.stringify({ plan: { personalBest: 350 }, entries: [] }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.plan.personalBest, 350);
  assert.equal(r.entries.length, 0);
});

test('import: drops invalid entry rows and reports the count', () => {
  const exported = JSON.stringify({
    plan: { personalBest: 400 },
    entries: [
      { date: '2026-12-01', zone: 'green', peakFlow: 380 },
      { date: '2026-02-30', zone: 'green' },           // impossible date
      { date: '2026-12-02', zone: 'purple' },            // bad zone
      { date: 'not-a-date', zone: 'red' },               // bad date format
      { date: '2026-12-03', zone: 'yellow', peakFlow: 200 }
    ]
  });
  const r = IMP.parseImport(exported, 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.entries.length, 2);
  assert.equal(r.dropped, 3);
});

test('import: sanitizes out-of-range personal best', () => {
  const r = IMP.parseImport(JSON.stringify({ plan: { personalBest: 99999 }, entries: [] }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.plan.personalBest, null);
});

test('import: sanitizes out-of-domain pollen level', () => {
  const r = IMP.parseImport(JSON.stringify({
    plan: {},
    entries: [{ date: '2026-12-01', zone: 'green', pollenLevel: 99 }]
  }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.entries[0].pollenLevel, null);
});

test('import: caps overly long plan text fields', () => {
  const long = 'X'.repeat(5000);
  const r = IMP.parseImport(JSON.stringify({ plan: { green: long }, entries: [] }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.plan.green.length, 2000);
});

test('import: filters unknown triggers', () => {
  const r = IMP.parseImport(JSON.stringify({
    plan: { triggers: ['ozone', 'bogus', 'pollen', 'ozone'] },
    entries: []
  }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.deepEqual(r.plan.triggers, ['ozone', 'pollen']);
});

test('import: handles empty entries array', () => {
  const r = IMP.parseImport(JSON.stringify({ plan: { personalBest: 400 }, entries: [] }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.entries.length, 0);
  assert.equal(r.dropped, 0);
});

test('import: handles missing entries field', () => {
  const r = IMP.parseImport(JSON.stringify({ plan: { personalBest: 400 } }), 'en', ['denver']);
  assert.equal(r.ok, true);
  assert.equal(r.entries.length, 0);
});

/* ---------- js/whatif.js: scenario lab ---------- */

test('whatif: clamp keeps values inside bounds', () => {
  assert.equal(WI.clamp('aqiO3', 500), 300);
  assert.equal(WI.clamp('aqiO3', -10), 0);
  assert.equal(WI.clamp('aqiO3', 150), 150);
  assert.equal(WI.clamp('pollenLevel', 5), 3);
  assert.equal(WI.clamp('pollenLevel', -1), 0);
  assert.equal(WI.clamp('tempMaxF', 200), 120);
  assert.equal(WI.clamp('tempMaxF', 0), 20);
  assert.equal(WI.clamp('humidity', 150), 100);
  assert.equal(WI.clamp('prevBad', 5), 1);
});

test('whatif: clamp returns midpoint for null/undefined/non-finite', () => {
  assert.equal(WI.clamp('aqiO3', null), 150);
  assert.equal(WI.clamp('aqiO3', undefined), 150);
  assert.equal(WI.clamp('aqiO3', NaN), 150);
  assert.equal(WI.clamp('aqiO3', Infinity), 150);
  assert.equal(WI.clamp('pollenLevel', null), 1.5);
});

test('whatif: clamp returns null for unknown keys', () => {
  assert.equal(WI.clamp('unknownKey', 50), null);
});

test('whatif: scenario builds a complete sanitized object', () => {
  const sc = WI.scenario({ aqiO3: 200, aqiPM25: 80, pollenLevel: 3, tempMaxF: 95, humidity: 60, prevBad: 1 });
  assert.equal(sc.aqiO3, 200);
  assert.equal(sc.aqiPM25, 80);
  assert.equal(sc.pollenLevel, 3);
  assert.equal(sc.tempMaxF, 95);
  assert.equal(sc.humidity, 60);
  assert.equal(sc.prevBad, 1);
});

test('whatif: scenario fills missing keys with midpoints', () => {
  const sc = WI.scenario({});
  assert.equal(sc.aqiO3, 150);
  assert.equal(sc.aqiPM25, 150);
  assert.equal(sc.pollenLevel, 1.5);
  assert.equal(sc.tempMaxF, 70);
  assert.equal(sc.humidity, 50);
  assert.equal(sc.prevBad, 0.5);
});

test('whatif: predict returns null when model is not ready', () => {
  assert.equal(WI.predict(null, {}), null);
  assert.equal(WI.predict({ status: 'insufficient' }, {}), null);
});

test('whatif: predict returns probability, band, and contributions for a ready model', () => {
  const entries = D.generate('2026-11-30', 75, 400, 42);
  const trained = M.train(entries);
  assert.equal(trained.status, 'ready');
  const r = WI.predict(trained, { aqiO3: 150, aqiPM25: 50, pollenLevel: 3, tempMaxF: 90, humidity: 50, prevBad: 1 });
  assert.ok(r);
  assert.ok(r.p >= 0 && r.p <= 1);
  assert.ok(['low', 'elevated', 'high'].includes(r.band));
  assert.equal(r.contributions.length, M.FEATURES.length);
  assert.ok(r.scenario);
  assert.equal(r.scenario.aqiO3, 150);
});

test('whatif: higher ozone increases predicted risk on the demo model', () => {
  const entries = D.generate('2026-11-30', 75, 400, 42);
  const trained = M.train(entries);
  const low = WI.predict(trained, { aqiO3: 20, aqiPM25: 30, pollenLevel: 0, tempMaxF: 70, humidity: 40, prevBad: 0 });
  const high = WI.predict(trained, { aqiO3: 180, aqiPM25: 30, pollenLevel: 0, tempMaxF: 70, humidity: 40, prevBad: 0 });
  assert.ok(high.p > low.p, 'higher ozone should mean higher risk on the demo pattern');
});

test('whatif: contributions sum approximately to the logit', () => {
  const entries = D.generate('2026-11-30', 75, 400, 42);
  const trained = M.train(entries);
  const r = WI.predict(trained, { aqiO3: 100, aqiPM25: 60, pollenLevel: 2, tempMaxF: 85, humidity: 55, prevBad: 1 });
  const sumContrib = r.contributions.reduce((a, c) => a + c.contribution, 0);
  const logit = Math.log(r.p / (1 - r.p));
  const bias = trained.model.b;
  assert.ok(Math.abs((bias + sumContrib) - logit) < 1e-6, 'bias + contributions should equal the logit');
});

test('whatif: BOUNDS exposes all six feature keys', () => {
  const keys = Object.keys(WI.BOUNDS).sort();
  assert.deepEqual(keys, ['aqiO3', 'aqiPM25', 'humidity', 'pollenLevel', 'prevBad', 'tempMaxF']);
});

/* ---------- i18n parity for new keys ---------- */

test('i18n: all new import keys exist in EN and ES with matching placeholders', () => {
  const keys = ['import_btn', 'import_label', 'import_run', 'import_ok', 'import_ok_dropped',
    'import_not_json', 'import_not_object', 'import_not_export', 'import_confirm', 'import_empty'];
  keys.forEach(k => {
    assert.ok(k in I.en, 'EN missing: ' + k);
    assert.ok(k in I.es, 'ES missing: ' + k);
    const phEn = (String(I.en[k]).match(/\{\w+\}/g) || []).sort().join(',');
    const phEs = (String(I.es[k]).match(/\{\w+\}/g) || []).sort().join(',');
    assert.equal(phEs, phEn, 'placeholder mismatch: ' + k);
  });
});

test('i18n: all new whatif keys exist in EN and ES with matching placeholders', () => {
  const keys = ['whatif_h', 'whatif_intro', 'whatif_no_model', 'whatif_ozone', 'whatif_pm25',
    'whatif_pollen', 'whatif_temp', 'whatif_humidity', 'whatif_prevbad', 'whatif_risk',
    'whatif_reset', 'whatif_contrib_h', 'whatif_note'];
  keys.forEach(k => {
    assert.ok(k in I.en, 'EN missing: ' + k);
    assert.ok(k in I.es, 'ES missing: ' + k);
    const phEn = (String(I.en[k]).match(/\{\w+\}/g) || []).sort().join(',');
    const phEs = (String(I.es[k]).match(/\{\w+\}/g) || []).sort().join(',');
    assert.equal(phEs, phEn, 'placeholder mismatch: ' + k);
  });
});

test('i18n: all new onboarding keys exist in EN and ES with matching placeholders', () => {
  const keys = ['onboard_h', 'onboard_step1', 'onboard_step2', 'onboard_step3', 'onboard_dismiss', 'onboard_done'];
  keys.forEach(k => {
    assert.ok(k in I.en, 'EN missing: ' + k);
    assert.ok(k in I.es, 'ES missing: ' + k);
    const phEn = (String(I.en[k]).match(/\{\w+\}/g) || []).sort().join(',');
    const phEs = (String(I.es[k]).match(/\{\w+\}/g) || []).sort().join(',');
    assert.equal(phEs, phEn, 'placeholder mismatch: ' + k);
  });
});

test('i18n: no English copied into Spanish for new keys', () => {
  const SAME_OK = new Set([]);
  const newKeys = ['import_btn', 'import_label', 'import_run', 'import_ok', 'import_ok_dropped',
    'import_not_json', 'import_not_object', 'import_not_export', 'import_confirm', 'import_empty',
    'whatif_h', 'whatif_intro', 'whatif_no_model', 'whatif_ozone', 'whatif_pm25',
    'whatif_pollen', 'whatif_temp', 'whatif_humidity', 'whatif_prevbad', 'whatif_risk',
    'whatif_reset', 'whatif_contrib_h', 'whatif_note',
    'onboard_h', 'onboard_step1', 'onboard_step2', 'onboard_step3', 'onboard_dismiss', 'onboard_done'];
  const copied = newKeys.filter(k => I.es[k] === I.en[k] && !SAME_OK.has(k));
  assert.deepEqual(copied, []);
});

/* ---------- index.html contains new UI elements ---------- */

test('html: onboarding section exists with all steps', () => {
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="onboarding"'));
  assert.ok(html.includes('id="onboard-step1"'));
  assert.ok(html.includes('id="onboard-step2"'));
  assert.ok(html.includes('id="onboard-step3"'));
  assert.ok(html.includes('id="onboard-dismiss"'));
});

test('html: what-if card exists with all sliders', () => {
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="whatif-card"'));
  assert.ok(html.includes('id="wi-o3"'));
  assert.ok(html.includes('id="wi-pm25"'));
  assert.ok(html.includes('id="wi-pollen"'));
  assert.ok(html.includes('id="wi-temp"'));
  assert.ok(html.includes('id="wi-humidity"'));
  assert.ok(html.includes('id="wi-prevbad"'));
  assert.ok(html.includes('id="whatif-risk"'));
  assert.ok(html.includes('id="whatif-reset"'));
});

test('html: import UI exists in data card', () => {
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="import-toggle"'));
  assert.ok(html.includes('id="import-box"'));
  assert.ok(html.includes('id="import-text"'));
  assert.ok(html.includes('id="import-run"'));
});

test('html: import.js and whatif.js script tags are present', () => {
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /<script src="js\/import\.js\?v=/);
  assert.match(html, /<script src="js\/whatif\.js\?v=/);
});

test('sw: import.js and whatif.js are in the service worker ASSETS', () => {
  const fs = require('fs');
  const path = require('path');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.ok(sw.includes("'js/import.js'"));
  assert.ok(sw.includes("'js/whatif.js'"));
});
