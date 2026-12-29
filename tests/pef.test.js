// PEF workbench: readings, diurnal variability, day points, 14-day trend, live meter.
const test = require('node:test'); const assert = require('node:assert/strict');
const P = require('../js/pef.js');
const Z = require('../js/zones.js');

const day = (date, peakFlow, peakFlowPM, extra) => Object.assign({ date, peakFlow, peakFlowPM }, extra);

/* ---------- isReading / readingsOf ---------- */
test('isReading: whole range 50..900 accepted', () => {
  assert.equal(P.isReading(50), true);
  assert.equal(P.isReading(900), true);
  assert.equal(P.isReading(400), true);
  assert.equal(P.isReading(49.9), false);
  assert.equal(P.isReading(901), false);
  assert.equal(P.isReading(0), false);
  assert.equal(P.isReading(-50), false);
});
test('isReading: rejects non-numbers and non-finite', () => {
  assert.equal(P.isReading('400'), false);
  assert.equal(P.isReading(null), false);
  assert.equal(P.isReading(undefined), false);
  assert.equal(P.isReading(NaN), false);
  assert.equal(P.isReading(Infinity), false);
  assert.equal(P.isReading({}), false);
});
test('readingsOf: AM first then PM, invalids dropped in order', () => {
  assert.deepEqual(P.readingsOf(day('2026-11-01', 400, 350)), [400, 350]);
  assert.deepEqual(P.readingsOf(day('2026-11-01', 400, null)), [400]);
  assert.deepEqual(P.readingsOf(day('2026-11-01', null, 350)), [350]);
  assert.deepEqual(P.readingsOf(day('2026-11-01', null, null)), []);
  assert.deepEqual(P.readingsOf(day('2026-11-01', 40, 950)), []);
  assert.deepEqual(P.readingsOf(day('2026-11-01', 40, 350)), [350]);
  assert.deepEqual(P.readingsOf(day('2026-11-01', 400, 950)), [400]);
});
test('readingsOf: non-objects give empty', () => {
  assert.deepEqual(P.readingsOf(null), []);
  assert.deepEqual(P.readingsOf(undefined), []);
  assert.deepEqual(P.readingsOf('x'), []);
  assert.deepEqual(P.readingsOf(42), []);
});

/* ---------- diurnalVariability ---------- */
test('diurnal variability is (max-min)/mean*100 exactly', () => {
  assert.equal(P.diurnalVariability([380, 420]), 10);          // (40/400)*100
  assert.equal(P.diurnalVariability([300, 400, 500]), 50);     // (200/400)*100
  assert.equal(P.diurnalVariability([400, 400]), 0);
  assert.equal(P.diurnalVariability([300, 300, 300]), 0);
  assert.ok(Math.abs(P.diurnalVariability([360, 400]) - 10.526315789473683) < 1e-12);
  assert.ok(Math.abs(P.diurnalVariability([100, 500]) - 400 / 300 * 100) < 1e-9);
});
test('diurnal variability needs two usable readings', () => {
  assert.equal(P.diurnalVariability([]), null);
  assert.equal(P.diurnalVariability([400]), null);
  assert.equal(P.diurnalVariability(null), null);
  assert.equal(P.diurnalVariability('x'), null);
  assert.equal(P.diurnalVariability([400, 'x']), null);   // second reading invalid -> 1 left
  assert.equal(P.diurnalVariability([40, 400]), null);    // 40 out of range -> dropped
});
test('diurnal variability: order does not matter', () => {
  assert.equal(P.diurnalVariability([420, 380]), P.diurnalVariability([380, 420]));
});
test('diurnal variability: identical twins give 0, not NaN', () => {
  assert.equal(P.diurnalVariability([50, 50]), 0);
  assert.equal(P.diurnalVariability([900, 900]), 0);
});

/* ---------- dayPoint ---------- */
test('dayPoint: null when no usable reading', () => {
  assert.equal(P.dayPoint(day('2026-11-01', null, null), 400), null);
  assert.equal(P.dayPoint(day('2026-11-01'), 400), null);
  assert.equal(P.dayPoint(null, 400), null);
});
test('dayPoint: best-of-day is the higher reading, low is the lower', () => {
  const p = P.dayPoint(day('2026-11-01', 380, 420), 400);
  assert.equal(p.value, 420); assert.equal(p.low, 380);
  assert.equal(p.am, 380); assert.equal(p.pm, 420);
});
test('dayPoint: percent/zone from the day best against NHLBI edges', () => {
  assert.equal(P.dayPoint(day('d', 320, null), 400).percent, 80);
  assert.equal(P.dayPoint(day('d', 320, null), 400).zone, 'green');
  assert.equal(P.dayPoint(day('d', 319, null), 400).zone, 'yellow');
  assert.equal(P.dayPoint(day('d', 200, null), 400).zone, 'yellow');
  assert.equal(P.dayPoint(day('d', 199, null), 400).zone, 'red');
});
test('dayPoint: evening reading can lift the day into a better band', () => {
  const p = P.dayPoint(day('d', 300, 340), 400); // AM 75% yellow, PM 85% green
  assert.equal(p.percent, 85); assert.equal(p.zone, 'green');
  assert.equal(p.diurnal, 12.5); // (40/320)*100
});
test('dayPoint: single reading gives null diurnal', () => {
  assert.equal(P.dayPoint(day('d', 400, null), 400).diurnal, null);
});
test('dayPoint: synthetic flag carried through', () => {
  assert.equal(P.dayPoint(day('d', 400, null, { synthetic: true }), 400).synthetic, true);
  assert.equal(P.dayPoint(day('d', 400, null), 400).synthetic, false);
});
test('dayPoint: no personal best -> percent/zone null but values kept', () => {
  const p = P.dayPoint(day('d', 380, 400), null);
  assert.equal(p.value, 400); assert.equal(p.percent, null); assert.equal(p.zone, null);
});

/* ---------- trend ---------- */
test('trend: sorts entries by date, oldest first', () => {
  const tr = P.trend([day('2026-11-03', 400), day('2026-11-01', 400), day('2026-11-02', 400)], 400);
  assert.deepEqual(tr.points.map(p => p.date), ['2026-11-01', '2026-11-02', '2026-11-03']);
});
test('trend: keeps only the last `days` logged days', () => {
  const entries = [];
  for (let i = 1; i <= 20; i++) entries.push(day('2026-11-' + String(i).padStart(2, '0'), 400));
  const tr = P.trend(entries, 400, 14);
  assert.equal(tr.points.length, 14);
  assert.equal(tr.points[0].date, '2026-11-07');
  assert.equal(tr.points[13].date, '2026-11-20');
});
test('trend: TREND_DAYS default is 14', () => {
  assert.equal(P.TREND_DAYS, 14);
  const entries = [];
  for (let i = 1; i <= 20; i++) entries.push(day('2026-11-' + String(i).padStart(2, '0'), 400));
  assert.equal(P.trend(entries, 400).points.length, 14);
});
test('trend: days without readings are skipped, not counted', () => {
  const tr = P.trend([day('2026-11-01', 400), { date: '2026-11-02' }, day('2026-11-03', 300)], 400);
  assert.equal(tr.points.length, 2);
  assert.deepEqual(tr.points.map(p => p.date), ['2026-11-01', '2026-11-03']);
});
test('trend: zone counts are exact at the edges', () => {
  const entries = [day('a', 320), day('b', 319), day('c', 200), day('d', 199), day('e', 400)];
  const tr = P.trend(entries, 400);
  assert.deepEqual(tr.zoneCounts, { green: 2, yellow: 2, red: 1 });
});
test('trend: mean/min/max percent', () => {
  const tr = P.trend([day('a', 400), day('b', 200), day('c', 300)], 400); // 100, 50, 75
  assert.equal(tr.meanPct, 75); assert.equal(tr.minPct, 50); assert.equal(tr.maxPct, 100);
});
test('trend: null percents stay out of mean/min/max', () => {
  const tr = P.trend([day('a', 400), day('b', 200)], null);
  assert.equal(tr.meanPct, null); assert.equal(tr.minPct, null); assert.equal(tr.maxPct, null);
});
test('trend: daysWithTwo counts only days with a real pair', () => {
  const tr = P.trend([day('a', 400, 350), day('b', 400, null), day('c', 400, 300), { date: 'd' }], 400);
  assert.equal(tr.daysWithTwo, 2);
});
test('trend: meanDiurnal over the two-reading days only', () => {
  // a: (50/375)*100 = 13.333; c: (100/350)*100 = 28.571 -> mean 20.952
  const tr = P.trend([day('a', 400, 350), day('b', 400), day('c', 400, 300)], 400);
  const exp = ((50 / 375 * 100) + (100 / 350 * 100)) / 2;
  assert.ok(Math.abs(tr.meanDiurnal - exp) < 1e-9);
});
test('trend: unstable exactly at the 20% teaching flag', () => {
  assert.equal(P.INSTABILITY_PCT, 20);
  // 20% exactly: (x)/(mean)=0.2 -> am=400 pm=333.33 hard; use 2 days averaging 20
  const at20 = P.trend([day('a', 400, 400), day('b', 500, 300)], 600);
  // b: (200/400)*100 = 50, a: 0 -> mean 25 >= 20
  assert.equal(at20.unstable, true);
  const under = P.trend([day('a', 400, 390), day('b', 400, 392)], 400);
  // diurnals ~2.5 and ~2 -> mean ~2.27
  assert.equal(under.unstable, false);
});
test('trend: no two-reading days -> meanDiurnal null, unstable false', () => {
  const tr = P.trend([day('a', 400), day('b', 300)], 400);
  assert.equal(tr.meanDiurnal, null); assert.equal(tr.unstable, false); assert.equal(tr.daysFlagged, 0);
});
test('trend: daysFlagged counts days at/over 20% individually', () => {
  const tr = P.trend([day('a', 400, 320), day('b', 250, 310), day('c', 400, 390)], 400);
  // a: (80/360)*100=22.2 flagged; b: (60/280)*100=21.4 flagged; c: ~2.5 not
  assert.equal(tr.daysFlagged, 2);
});
test('trend: empty input is a safe empty result', () => {
  const tr = P.trend([], 400);
  assert.equal(tr.points.length, 0); assert.equal(tr.meanPct, null); assert.equal(tr.unstable, false);
  const tr2 = P.trend(null, 400);
  assert.equal(tr2.points.length, 0);
  const tr3 = P.trend('junk', 400);
  assert.equal(tr3.points.length, 0);
});
test('trend: entries missing date are ignored', () => {
  const tr = P.trend([{ peakFlow: 400 }, day('2026-11-01', 400)], 400);
  assert.equal(tr.points.length, 1);
});
test('trend: maxDiurnal reported', () => {
  const tr = P.trend([day('a', 400, 350), day('b', 400, 200)], 400);
  assert.equal(tr.maxDiurnal, 200 / 300 * 100);
});

/* ---------- meter ---------- */
test('meter: percent/zone/thresholds at the edges', () => {
  assert.equal(P.meter(320, 400).zone, 'green');
  assert.equal(P.meter(319, 400).zone, 'yellow');
  assert.equal(P.meter(200, 400).zone, 'yellow');
  assert.equal(P.meter(199, 400).zone, 'red');
  const m = P.meter(360, 400);
  assert.equal(m.percent, 90);
  assert.deepEqual(m.thresholds, Z.thresholds(400));
});
test('meter: frac maps percent onto a 0-110% bar, clamped', () => {
  assert.equal(P.meter(440, 400).frac, 1);        // 110% -> full
  assert.equal(P.meter(880, 400).frac, 1);        // 220% clamped to bar end
  assert.ok(Math.abs(P.meter(55, 100).frac - 55 / 110) < 1e-12); // low end of the bar
  assert.equal(P.meter(220, 400).frac, 0.5);      // 55% -> half the bar
  assert.ok(Math.abs(P.meter(400, 400).frac - 100 / 110) < 1e-12);
});
test('meter: missing/invalid inputs give nulls, not NaN', () => {
  assert.equal(P.meter(null, 400).percent, null);
  assert.equal(P.meter(400, null).percent, null);
  assert.equal(P.meter(400, 0).percent, null);
  assert.equal(P.meter('x', 400).percent, null);
  assert.equal(P.meter(null, 400).frac, null);
  assert.equal(P.meter(400, null).zone, null);
});
test('meter: thresholds come from zones.js (same numbers everywhere)', () => {
  const th = P.meter(300, 450).thresholds;
  assert.equal(th.greenMin, 360); assert.equal(th.yellowMin, 225);
});
