/* BreatheEasy: workbench self-tests (pure functions, no DOM, no network).
 *
 * The "Run self-tests" button in the Workbench tab calls run() and prints this same list.
 * Every check has an independently written expected answer: the NHLBI 80 % / 50 % peak-flow
 * zone edges, the diurnal-variability formula worked by hand, the comparator's non-worsening
 * invariant swept over an exposure grid, the FIPS 180-4 SHA-256 known-answer vectors
 * (including the million-'a' message), CSV formula-injection escaping, signed-export
 * tamper detection, and the #breathe= URL-hash round trip. Deterministic: no randomness,
 * no clock, no fetch.
 */
(function (root) {
  'use strict';
  function load(name, key) {
    if (typeof require !== 'undefined') return require(name);
    return root[key];
  }
  var Z = null, P = null, T = null, S = null;
  function modules() {
    if (!Z) {
      Z = load('./zones.js', 'BE_Zones'); P = load('./pef.js', 'BE_Pef');
      T = load('./triggers.js', 'BE_Triggers'); S = load('./sign.js', 'BE_Sign');
    }
    return { Z: Z, P: P, T: T, S: S };
  }

  var GROUPS = [
    'PEF zone boundaries', 'Diurnal variability', 'Trigger comparator',
    'SHA-256', 'CSV safety', 'Signed export', 'URL hash'
  ];

  function run() {
    var m = modules(), checks = [];
    function add(id, group, actual, expected) {
      checks.push({ id: id, group: group, actual: actual, expected: expected, pass: actual === expected });
    }
    function ok(id, group, cond, actual) {
      checks.push({ id: id, group: group, actual: actual != null ? actual : cond, expected: true, pass: cond === true });
    }

    /* ---- PEF zone boundaries (NHLBI 80 % / 50 %) ---- */
    var Z_ = m.Z;
    add('pf_pct_floor_7999', 'PEF zone boundaries', Z_.peakFlowPercent(319.99, 400), 79);
    add('pf_pct_exact_80', 'PEF zone boundaries', Z_.peakFlowPercent(320, 400), 80);
    add('pf_pct_exact_50', 'PEF zone boundaries', Z_.peakFlowPercent(200, 400), 50);
    add('pf_pct_below_50', 'PEF zone boundaries', Z_.peakFlowPercent(199.99, 400), 49);
    var edge = [0, 49.9, 50, 79.9, 80, 100, 110].map(function (p) { return Z_.zoneFromPercent(p); });
    add('zone_edges_sweep', 'PEF zone boundaries', edge.join(','), 'red,red,yellow,yellow,green,green,green');
    ok('zone_7999_is_yellow', 'PEF zone boundaries', Z_.assess({ peakFlow: 319.99, personalBest: 400, symptoms: [] }).zone === 'yellow');
    ok('zone_80_is_green', 'PEF zone boundaries', Z_.assess({ peakFlow: 320, personalBest: 400, symptoms: [] }).zone === 'green');
    ok('zone_4999_is_red', 'PEF zone boundaries', Z_.assess({ peakFlow: 199.99, personalBest: 400, symptoms: [] }).zone === 'red');
    ok('zone_50_is_yellow', 'PEF zone boundaries', Z_.assess({ peakFlow: 200, personalBest: 400, symptoms: [] }).zone === 'yellow');
    var th = Z_.thresholds(450);
    ok('thresholds_450', 'PEF zone boundaries', th.greenMin === 360 && th.yellowMin === 225, th.greenMin + '/' + th.yellowMin);

    /* ---- Diurnal variability: (max - min) / mean * 100 ---- */
    var P_ = m.P;
    add('diurnal_two_readings', 'Diurnal variability', P_.diurnalVariability([380, 420]), 10);
    add('diurnal_three_readings', 'Diurnal variability', P_.diurnalVariability([300, 400, 500]), 50);
    ok('diurnal_needs_two', 'Diurnal variability', P_.diurnalVariability([400]) === null && P_.diurnalVariability([]) === null);
    ok('diurnal_flag_20', 'Diurnal variability', P_.INSTABILITY_PCT === 20);
    var t14 = P_.trend([
      { date: '2026-11-01', peakFlow: 400, peakFlowPM: 320 }, // diurnal 22.2% -> flagged
      { date: '2026-11-02', peakFlow: 250, peakFlowPM: 310 }, // 77.5% -> yellow; diurnal 21.4% -> flagged
      { date: '2026-11-03', peakFlow: 400 }
    ], 400);
    ok('trend_counts_and_flag', 'Diurnal variability',
      t14.daysWithTwo === 2 && t14.daysFlagged === 2 && t14.unstable === true, t14.daysWithTwo + '/' + t14.daysFlagged);
    ok('trend_window_14', 'Diurnal variability', (function () {
      var many = [];
      for (var i = 0; i < 30; i++) many.push({ date: '2026-10-' + String(i + 1).padStart(2, '0'), peakFlow: 400 });
      return P_.trend(many, 400, 14).points.length === 14;
    })());
    ok('trend_zone_counts', 'Diurnal variability', t14.zoneCounts.green === 2 && t14.zoneCounts.yellow === 1 && t14.zoneCounts.red === 0,
      JSON.stringify(t14.zoneCounts));

    /* ---- Trigger comparator ---- */
    var T_ = m.T;
    var exposure = { dust: 3, mold: 2, smoke: 1, pollen: 2, outdoor: 140, cold: 3 };
    var cmp = T_.compare(exposure);
    ok('compare_five_interventions', 'Trigger comparator', cmp.results.length === 5, cmp.results.length);
    var nonWorse = true, monotone = true, grid = [];
    for (var d = 0; d <= 3; d++) for (var mld = 0; mld <= 3; mld++) for (var sm = 0; sm <= 3; sm++) {
      var e = { dust: d, mold: mld, smoke: sm, pollen: d, outdoor: 40 * d + 100 * mld, cold: d + sm };
      var c = T_.compare(e);
      c.results.forEach(function (r) {
        if (r.burdenAfter > c.baseline + 1e-9) nonWorse = false;
        if (c.baseline > 0 && (r.reductionPct < -1e-9 || r.reductionPct > 100 + 1e-9)) monotone = false;
      });
      grid.push(c.baseline);
    }
    ok('non_worsening_sweep', 'Trigger comparator', nonWorse, nonWorse);
    ok('reduction_pct_bounds_sweep', 'Trigger comparator', monotone, monotone);
    var combo = cmp.results.filter(function (r) { return r.id === 'combo'; })[0];
    var cov = T_.comboCovers();
    var comboExact = Math.abs(cov.dust - (1 - (1 - 0.45) * (1 - 0.65) * (1 - 0) * (1 - 0))) < 1e-12 &&
      Math.abs(cov.cold - (1 - (1 - 0) * (1 - 0) * (1 - 0) * (1 - 0.65))) < 1e-12 &&
      Math.abs(cov.outdoor - (1 - (1 - 0.25) * (1 - 0) * (1 - 0.45) * (1 - 0))) < 1e-12;
    ok('combo_multiplicative_covers', 'Trigger comparator', comboExact, JSON.stringify(cov));
    ok('combo_beats_each', 'Trigger comparator', combo.burdenAfter <= Math.min.apply(null, cmp.results.filter(function (r) { return r.id !== 'combo'; }).map(function (r) { return r.burdenAfter; })) + 1e-9,
      combo.burdenAfter);
    var hepa = cmp.results.filter(function (r) { return r.id === 'hepa'; })[0];
    ok('hepa_lift_matches_formula', 'Trigger comparator',
      Math.abs(hepa.symptomFreeLift - (hepa.roughBeforeDays - hepa.roughAfterDays)) < 1e-9 &&
      hepa.symptomFreeLift > 0, hepa.symptomFreeLift);
    var zero = T_.compare({ dust: 0, mold: 0, smoke: 0, pollen: 0, outdoor: 0, cold: 0 });
    ok('zero_baseline_null_pcts', 'Trigger comparator',
      zero.results.every(function (r) { return r.reductionPct === null && r.symptomFreeLift === 0; }), zero.baseline);

    /* ---- SHA-256: FIPS 180-4 known-answer vectors ---- */
    var S_ = m.S;
    add('sha_empty', 'SHA-256', S_.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    add('sha_abc', 'SHA-256', S_.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    add('sha_448bit', 'SHA-256', S_.sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    add('sha_896bit', 'SHA-256', S_.sha256('abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu'),
      'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');
    var million = new Array(1000001).join('a');
    add('sha_million_a', 'SHA-256', S_.sha256(million), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
    ok('sha_utf8_multibyte', 'SHA-256', S_.sha256('é') !== S_.sha256('e') && S_.sha256('😷').length === 64);

    /* ---- CSV safety ---- */
    add('csv_formula_eq', 'CSV safety', S_.csvCell('=1+1'), "'=1+1");
    add('csv_formula_plus', 'CSV safety', S_.csvCell('+cmd'), "'+cmd");
    add('csv_formula_minus', 'CSV safety', S_.csvCell('-2'), "'-2");
    add('csv_formula_at', 'CSV safety', S_.csvCell('@SUM(1)'), "'@SUM(1)");
    add('csv_formula_tab', 'CSV safety', S_.csvCell('\t=1'), "'\t=1");
    add('csv_quotes_doubled', 'CSV safety', S_.csvCell('say "hi"'), '"say ""hi"""');
    add('csv_comma_wrapped', 'CSV safety', S_.csvCell('a,b'), '"a,b"');
    add('csv_newline_wrapped', 'CSV safety', S_.csvCell('a\nb'), '"a\nb"');
    ok('csv_plain_unchanged', 'CSV safety', S_.csvCell('Dr. Smith, call x210') === '"Dr. Smith, call x210"');

    /* ---- Signed export ---- */
    var payload = S_.buildPayload({ plan: { personalBest: 400, green: 'Daily controller', yellow: 'Add reliever', red: 'Call doctor', triggers: ['ozone'] },
      entries: [{ date: '2026-11-20', zone: 'yellow', percent: 70, peakFlow: 320, reliever: true }], generatedAt: '2026-11-22T00:00:00Z' });
    var signed = S_.signedJson(payload);
    ok('signed_roundtrip', 'Signed export', S_.verify(signed).ok === true);
    var tampered = signed.replace('Daily controller', 'Daily controllre');
    ok('tamper_detected', 'Signed export', S_.verify(tampered).reason === 'tampered', S_.verify(tampered).reason);
    ok('tamper_hex_mismatch', 'Signed export', (function () { var v = S_.verify(tampered); return v.expected !== v.actual; })());
    ok('bad_json_refused', 'Signed export', S_.verify('not json').reason === 'not_json');
    ok('plain_payload_refused', 'Signed export', S_.verify(JSON.stringify(payload)).reason === 'not_export');
    var csvOut = S_.signedCsv(payload);
    ok('csv_has_integrity_row', 'Signed export', /integrity,sha256_canonical_payload,[0-9a-f]{64}/.test(csvOut));
    var mdOut = S_.signedMarkdown(payload, {});
    ok('md_has_hash_and_disclaimer', 'Signed export', /[0-9a-f]{64}/.test(mdOut) && /not a digital signature/i.test(mdOut));

    /* ---- URL hash ---- */
    var preset = { best: 400, triggers: ['ozone', 'cold'], exposure: { dust: 3, mold: 1, smoke: 0, pollen: 2, outdoor: 140, cold: 4 }, pf: 380, pfpm: 340 };
    var hash = S_.encodePreset(preset);
    ok('hash_prefix', 'URL hash', hash.indexOf('#breathe=') === 0);
    var back = S_.decodePreset(hash);
    ok('hash_roundtrip', 'URL hash', back !== null && back.best === 400 && back.pf === 380 && back.pfpm === 340 &&
      back.triggers.join(',') === 'ozone,cold' && back.exposure.dust === 3 && back.exposure.cold === 4, JSON.stringify(back));
    ok('hash_bad_refused', 'URL hash', S_.decodePreset('#breathe=%%%') === null && S_.decodePreset('#other=abc') === null && S_.decodePreset('') === null);
    ok('hash_tamper_sanitized', 'URL hash', (function () {
      var evil = S_.decodePreset('#breathe=' + S_.b64urlEncode(S_.utf8('{"v":1,"best":99999,"triggers":["ozone","<script>"],"exposure":{"dust":9}}')));
      return evil.best === undefined && evil.triggers.join(',') === 'ozone' && evil.exposure.dust === 3;
    })());

    var passed = checks.filter(function (c) { return c.pass; }).length;
    return { total: checks.length, passed: passed, failed: checks.length - passed, checks: checks, groups: GROUPS };
  }

  var api = { GROUPS: GROUPS, run: run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_Selftest = api;
})(typeof window !== 'undefined' ? window : this);
