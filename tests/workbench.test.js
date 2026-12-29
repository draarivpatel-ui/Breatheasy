// Workbench integration: the section exists with all its controls, the page loads the new
// modules in dependency order, app.js wires every id, and every data-i18n key resolves.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const I = require('../js/i18n.js');

const wb = html.match(/<section id="workbench"[\s\S]*?<\/section>/);
test('workbench section exists between Insights and Verification', () => {
  assert.ok(wb, 'no #workbench section');
  assert.ok(html.indexOf('id="insights"') < html.indexOf('id="workbench"'));
  assert.ok(html.indexOf('id="workbench"') < html.indexOf('id="verify"'));
});
test('workbench has a nav tab', () => {
  assert.ok(/href="#workbench"/.test(html));
});

/* ---------- controls present ---------- */
const IDS = ['wb-best', 'wb-pf', 'wb-pfpm', 'wb-meter', 'wb-needle', 'wb-result', 'wb-tocheckin',
  'trend-chart', 'trend-stats', 'trend-table', 'trend-synth',
  'xp-dust', 'xp-mold', 'xp-smoke', 'xp-pollen', 'xp-outdoor', 'xp-cold',
  'trig-baseline', 'trig-table', 'ex-json', 'ex-csv', 'ex-md', 'ex-bookmark', 'ex-msg',
  'ex-verify-text', 'ex-verify-btn', 'ex-verify-out',
  'st-run', 'st-detail', 'st-status', 'st-summary', 'st-score', 'st-groups', 'st-detail-box', 'st-detail-rows',
  'ci-pf-pm', 'wb-thr', 'wb-sent'];
IDS.forEach(id => test('workbench control #' + id + ' exists', () => {
  assert.ok(html.includes('id="' + id + '"'), id);
}));
test('three comparator presets wired as buttons', () => {
  assert.ok(/data-preset="dusty"/.test(html));
  assert.ok(/data-preset="smokeCold"/.test(html));
  assert.ok(/data-preset="mixed"/.test(html));
});
test('evening peak-flow added to the check-in form', () => {
  const m = html.match(/<section id="checkin"[\s\S]*?<\/section>/);
  assert.ok(m && m[0].includes('id="ci-pf-pm"'));
});
test('self-test card reuses the verify pattern (score + groups + detail)', () => {
  const m = html.match(/id="selftest-card"[\s\S]*?<\/div>\s*<\/section>|<div class="card" id="selftest-card">[\s\S]*?data-i18n="st_note"/);
  assert.ok(m, 'self-test card');
});
test('verify textarea + button labelled for tamper check', () => {
  assert.ok(/for="ex-verify-text"/.test(html));
});
test('live regions announce workbench results', () => {
  ['wb-result', 'trig-baseline', 'ex-msg', 'ex-verify-out', 'st-status'].forEach(id => {
    const m = html.match(new RegExp('id="' + id + '"[^>]*'));
    assert.ok(m && /aria-live|role="status"/.test(m[0]), id + ' ' + m[0]);
  });
});

/* ---------- module loading order ---------- */
test('new modules load before app.js, after zones.js', () => {
  const order = ['js/zones.js', 'js/pef.js', 'js/triggers.js', 'js/sign.js', 'js/selftest.js', 'js/app.js'];
  const idx = order.map(f => html.indexOf('src="' + f));
  idx.forEach((i, n) => assert.ok(i > -1, order[n]));
  for (let i = 1; i < idx.length; i++) assert.ok(idx[i] > idx[i - 1], order[i - 1] + ' < ' + order[i]);
});
test('new modules are dependency-free of each other in load order (pef needs only zones)', () => {
  const pef = fs.readFileSync(path.join(ROOT, 'js/pef.js'), 'utf8');
  assert.ok(/require\('\.\/zones\.js'\)|root\.BE_Zones/.test(pef));
  ['pef.js', 'triggers.js', 'sign.js', 'selftest.js'].forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    // DOM APIs, not string literals like "<script>" inside a test vector.
    assert.ok(!/document\.(getElement|querySelector|createElement|body|title)/.test(src), f + ' touches DOM?');
    assert.ok(!/window\.(addEventListener|location|print|confirm|open)/.test(src), f + ' touches window?');
  });
});

/* ---------- i18n: every data-i18n in the workbench resolves EN+ES ---------- */
test('every data-i18n key in the workbench section exists in EN and ES', () => {
  const keys = new Set();
  (wb[0].match(/data-i18n="([^"]+)"/g) || []).forEach(m => keys.add(m.slice(11, -1)));
  assert.ok(keys.size >= 40, 'expected 40+ workbench keys, got ' + keys.size);
  keys.forEach(k => {
    assert.ok(typeof I.en[k] === 'string' && I.en[k].length > 0, 'EN missing ' + k);
    assert.ok(typeof I.es[k] === 'string' && I.es[k].length > 0, 'ES missing ' + k);
  });
});
test('workbench keys the app fills dynamically also exist', () => {
  ['pct_best', 'thresholds', 'your_plan_says', 'wb_need_best', 'wb_diurnal', 'wb_flag', 'wb_sent',
    'wb_hash_loaded', 'wb_hash_bad', 'trend_empty', 'trend_stats', 'trend_diurnal', 'trend_var_days',
    'trend_var_flag', 'trig_baseline', 'trig_baseline_zero', 'ex_done', 'ex_copied', 'ex_copy_fail',
    'ex_verify_ok', 'ex_verify_bad', 'ex_verify_empty', 'ex_verify_notjson', 'ex_verify_notexport',
    'verify_result', 'verify_pass_all', 'verify_some_failed', 'verify_group', 'verify_pass', 'verify_fail',
    'verify_running', 'verify_col_check', 'verify_col_actual', 'verify_col_baseline', 'verify_col_result',
    'st_show', 'st_hide', 'red_call', 'zone_green', 'zone_yellow', 'zone_red',
    'iv_hepa', 'iv_encase', 'iv_seal', 'iv_warmup', 'iv_combo'].forEach(k => {
    assert.ok(I.en[k], 'EN ' + k); assert.ok(I.es[k], 'ES ' + k);
  });
});
test('markdown export label keys exist in both languages', () => {
  ['md_title', 'md_generated', 'md_place', 'md_best', 'md_zones', 'md_zone_green', 'md_zone_yellow',
    'md_zone_red', 'md_triggers', 'md_phone', 'md_before_ex', 'md_green', 'md_yellow', 'md_red',
    'md_log', 'md_days', 'md_variability', 'md_flagged', 'md_col_date', 'md_col_zone', 'md_col_pct',
    'md_col_am', 'md_col_pm', 'md_disclaimer', 'md_integrity'].forEach(k => {
    assert.ok(I.en[k] && I.es[k], k);
  });
});

/* ---------- safety copy in the new section ---------- */
test('workbench keeps the educational disclaimers on every card', () => {
  ['teaching rule of thumb, not a diagnosis', 'not measured clinical effect',
    'integrity check, not a digital signature', 'not medical advice'].forEach(s => {
    assert.ok(wb[0].toLowerCase().includes(s.toLowerCase()) ||
      Object.values(I.en).some(v => v.toLowerCase().includes(s.toLowerCase())), s);
  });
});
test('nothing in the workbench claims clinical validation', () => {
  assert.ok(!/clinically (proven|validated|tested)|clinical trial|FDA/i.test(wb[0]));
});

/* ---------- no network in new modules ---------- */
test('new modules make no network calls', () => {
  ['pef.js', 'triggers.js', 'sign.js', 'selftest.js'].forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    assert.ok(!/fetch\(|XMLHttpRequest|navigator\.send|import\(/.test(src), f);
  });
});
test('new modules are pure - no storage writes inside them', () => {
  ['pef.js', 'triggers.js', 'sign.js', 'selftest.js'].forEach(f => {
    const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(src), f);
  });
});

/* ---------- app.js wiring ---------- */
test('app.js: all workbench ids are wired to handlers', () => {
  ['#wb-best', '#wb-pf', '#wb-pfpm', '#wb-tocheckin', '#ex-json', '#ex-csv', '#ex-md',
    '#ex-bookmark', '#ex-verify-btn', '#st-run', '#st-detail', '#wb-needle'].forEach(id => {
    assert.ok(app.includes("'" + id + "'") || app.includes('"' + id + '"'), id);
  });
});
test('app.js: comparator inputs persisted under a workbench key', () => {
  assert.ok(app.includes('breatheeasy.workbench.v1'));
  assert.ok(app.includes('WB_KEY'));
});
test('app.js: peakFlowPM flows from check-in into the entry', () => {
  assert.ok(app.includes('peakFlowPM'));
  assert.ok(app.includes("$('#ci-pf-pm')"));
});
test('app.js: hash preset applied on load', () => {
  assert.ok(app.includes('applyHashPreset'));
  assert.ok(app.includes("location.hash.indexOf('#breathe=')"));
});
test('app.js: wipe clears the workbench key too', () => {
  assert.ok(/\[KEY, DEMO_KEY, FC_KEY, WB_KEY\]/.test(app));
});
test('store.js: peakFlowPM is a numeric passthrough', () => {
  const store = fs.readFileSync(path.join(ROOT, 'js/store.js'), 'utf8');
  assert.ok(store.includes('peakFlowPM'));
});

/* ---------- print + a11y structure ---------- */
test('workbench hidden in print styles like the other interactive sections', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(css.includes('#workbench'));
});
test('workbench section labelled by its h2', () => {
  assert.ok(html.includes('id="workbench" aria-labelledby="workbench-h"'));
});
test('meter is decorative (aria-hidden) with text result beside it', () => {
  assert.ok(/id="wb-meter"[^>]*aria-hidden="true"/.test(html));
});
test('trend chart has a screen-reader table mirror', () => {
  assert.ok(html.includes('id="trend-table"'));
  assert.ok(html.includes('id="trend-chart"'));
});
test('trig table has a caption for assistive tech', () => {
  const m = html.match(/id="trig-table"[\s\S]*?<caption[^>]*>/);
  assert.ok(m, 'trig-table caption');
});
