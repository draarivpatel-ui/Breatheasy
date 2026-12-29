// Trigger comparator: channels, burden math, interventions, non-worsening invariant, presets.
const test = require('node:test'); const assert = require('node:assert/strict');
const T = require('../js/triggers.js');

const ZERO = { dust: 0, mold: 0, smoke: 0, pollen: 0, outdoor: 0, cold: 0 };
const ALL3 = { dust: 3, mold: 3, smoke: 3, pollen: 3, outdoor: 200, cold: 7 };

/* ---------- model constants ---------- */
test('six channels in a fixed order', () => {
  assert.deepEqual(T.CHANNEL_KEYS, ['dust', 'mold', 'smoke', 'pollen', 'outdoor', 'cold']);
  assert.equal(T.CHANNELS.length, 6);
});
test('channel kinds: four levels, one aqi, one days', () => {
  const kinds = T.CHANNELS.map(c => c.kind);
  assert.deepEqual(kinds, ['level', 'level', 'level', 'level', 'aqi', 'days']);
});
test('model constants are the stated ones', () => {
  assert.equal(T.LEVEL_MAX, 3); assert.equal(T.COLD_MAX, 7); assert.equal(T.AQI_CAP, 200);
  assert.equal(T.DAYS, 14); assert.equal(T.MAX_ROUGH_P, 0.5); assert.equal(T.MAX_RED_P, 0.25);
});
test('five interventions: 4 written + 1 computed combo', () => {
  const ivs = T.interventions();
  assert.equal(ivs.length, 5);
  assert.deepEqual(ivs.map(i => i.id), ['hepa', 'encase', 'seal', 'warmup', 'combo']);
});

/* ---------- channelBurden ---------- */
test('channelBurden: level channels map 0-3 onto 0-100', () => {
  assert.equal(T.channelBurden('dust', 0), 0);
  assert.equal(T.channelBurden('dust', 3), 100);
  assert.ok(Math.abs(T.channelBurden('dust', 1.5) - 50) < 1e-12);
  assert.equal(T.channelBurden('mold', 3), 100);
  assert.equal(T.channelBurden('smoke', 3), 100);
  assert.equal(T.channelBurden('pollen', 3), 100);
});
test('channelBurden: levels above 3 clamp to 100', () => {
  assert.equal(T.channelBurden('dust', 9), 100);
});
test('channelBurden: aqi capped at 200 then halved', () => {
  assert.equal(T.channelBurden('outdoor', 200), 100);
  assert.equal(T.channelBurden('outdoor', 400), 100);
  assert.equal(T.channelBurden('outdoor', 500), 100);
  assert.equal(T.channelBurden('outdoor', 100), 50);
  assert.equal(T.channelBurden('outdoor', 50), 25);
});
test('channelBurden: cold days 0-7 onto 0-100', () => {
  assert.equal(T.channelBurden('cold', 0), 0);
  assert.equal(T.channelBurden('cold', 7), 100);
  assert.ok(Math.abs(T.channelBurden('cold', 3.5) - 50) < 1e-12);
  assert.equal(T.channelBurden('cold', 14), 100);
});
test('channelBurden: unknown channels and bad values are 0', () => {
  assert.equal(T.channelBurden('nope', 3), 0);
  assert.equal(T.channelBurden('dust', 'x'), 0);
  assert.equal(T.channelBurden('dust', NaN), 0);
  assert.equal(T.channelBurden('dust', Infinity), 0);
  assert.equal(T.channelBurden('dust', -1), 0);
  assert.equal(T.channelBurden('outdoor', 'high'), 0);
});

/* ---------- sanitizeExposure ---------- */
test('sanitizeExposure: zeroed when nothing valid', () => {
  assert.deepEqual(T.sanitizeExposure(null), ZERO);
  assert.deepEqual(T.sanitizeExposure(undefined), ZERO);
  assert.deepEqual(T.sanitizeExposure({}), ZERO);
  assert.deepEqual(T.sanitizeExposure('junk'), ZERO);
  assert.deepEqual(T.sanitizeExposure(42), ZERO);
});
test('sanitizeExposure: levels rounded and clamped to 0-3 ints', () => {
  const e = T.sanitizeExposure({ dust: 2.6, mold: -1, smoke: 9, pollen: 1.2 });
  assert.equal(e.dust, 3); assert.equal(e.mold, 0); assert.equal(e.smoke, 3); assert.equal(e.pollen, 1);
});
test('sanitizeExposure: outdoor clamped 0-500, cold 0-7', () => {
  const e = T.sanitizeExposure({ outdoor: 999, cold: 20 });
  assert.equal(e.outdoor, 500); assert.equal(e.cold, 7);
  const e2 = T.sanitizeExposure({ outdoor: -30, cold: -2 });
  assert.equal(e2.outdoor, 0); assert.equal(e2.cold, 0);
});
test('sanitizeExposure: strings coerce, junk zeroes', () => {
  const e = T.sanitizeExposure({ dust: '2', outdoor: '150', cold: '3', mold: 'abc' });
  assert.equal(e.dust, 2); assert.equal(e.outdoor, 150); assert.equal(e.cold, 3); assert.equal(e.mold, 0);
});

/* ---------- breakdown / burden ---------- */
test('burden is the equal-weight mean of six channel burdens', () => {
  assert.equal(T.burden(ZERO), 0);
  // all channels at max -> 100
  assert.ok(Math.abs(T.burden(ALL3) - (100 * 6) / 6) < 1e-9);
});
test('burden: only dust=3 -> 100/6', () => {
  assert.ok(Math.abs(T.burden({ dust: 3 }) - 100 / 6) < 1e-9);
});
test('breakdown exposes per-channel burdens', () => {
  const b = T.breakdown({ dust: 3, outdoor: 200 });
  assert.equal(b.byChannel.dust, 100); assert.equal(b.byChannel.outdoor, 100);
  assert.equal(b.byChannel.mold, 0); assert.equal(b.byChannel.cold, 0);
  assert.ok(Math.abs(b.burden - 200 / 6) < 1e-9);
  assert.deepEqual(b.exposure, T.sanitizeExposure({ dust: 3, outdoor: 200 }));
});
test('burden: a typical mixed exposure computes exactly', () => {
  // dust2=66.67, mold1=33.33, smoke0, pollen2=66.67, outdoor140->70, cold2->28.57 => sum 265.24 /6
  const exp = (200 / 3 + 100 / 3 + 0 + 200 / 3 + 70 + 200 / 7) / 6;
  assert.ok(Math.abs(T.burden({ dust: 2, mold: 1, smoke: 0, pollen: 2, outdoor: 140, cold: 2 }) - exp) < 1e-9);
});

/* ---------- apply ---------- */
test('apply: zero covers leaves burden untouched', () => {
  const e = { dust: 2, smoke: 2, outdoor: 100 };
  assert.ok(Math.abs(T.apply(e, {}) - T.burden(e)) < 1e-12);
});
test('apply: full covers zeroes everything', () => {
  const full = {}; T.CHANNEL_KEYS.forEach(k => { full[k] = 1; });
  assert.equal(T.apply(ALL3, full), 0);
});
test('apply: removes the stated fraction per channel only', () => {
  // dust 100 burden, remove 45% -> 55 left; others 0 -> composite 55/6
  const b = T.apply({ dust: 3 }, { dust: 0.45 });
  assert.ok(Math.abs(b - 55 / 6) < 1e-9);
});
test('apply: covers above 1 clamp, below 0 clamp, junk ignored', () => {
  const e = { dust: 3 };
  assert.equal(T.apply(e, { dust: 2 }), 0);          // >1 -> full removal
  assert.ok(Math.abs(T.apply(e, { dust: -1 }) - T.burden(e)) < 1e-9); // <0 -> nothing removed
  assert.ok(Math.abs(T.apply(e, { dust: NaN }) - T.burden(e)) < 1e-9);
  assert.ok(Math.abs(T.apply(e, { dust: 'x' }) - T.burden(e)) < 1e-9);
});
test('apply: unknown cover keys do nothing', () => {
  const e = { dust: 3 };
  assert.ok(Math.abs(T.apply(e, { bogus: 1 }) - T.burden(e)) < 1e-9);
});

/* ---------- comboCovers ---------- */
test('combo removes 1 - product of leftovers per channel', () => {
  const c = T.comboCovers();
  // dust: hepa .45, encase .65 -> left .55*.35=.1925 -> cover .8075
  assert.ok(Math.abs(c.dust - (1 - 0.55 * 0.35)) < 1e-12);
  // smoke: hepa .55, seal .50 -> left .45*.5=.225 -> cover .775
  assert.ok(Math.abs(c.smoke - (1 - 0.45 * 0.5)) < 1e-12);
  // pollen: hepa .30, seal .15 -> left .7*.85=.595 -> cover .405
  assert.ok(Math.abs(c.pollen - (1 - 0.7 * 0.85)) < 1e-12);
  // outdoor: hepa .25, seal .45 -> left .75*.55=.4125 -> cover .5875
  assert.ok(Math.abs(c.outdoor - (1 - 0.75 * 0.55)) < 1e-12);
  // cold: warmup .65 only -> cover .65
  assert.ok(Math.abs(c.cold - 0.65) < 1e-12);
  // mold: hepa .20, encase .35 -> left .8*.65=.52 -> cover .48
  assert.ok(Math.abs(c.mold - (1 - 0.8 * 0.65)) < 1e-12);
});
test('combo beats or ties every single step on every channel', () => {
  const c = T.comboCovers();
  T.CHANNEL_KEYS.forEach(k => {
    T.INTERVENTIONS.forEach(iv => assert.ok(c[k] >= (iv.covers[k] || 0) - 1e-12, k + ' ' + iv.id));
  });
});

/* ---------- rate mappings ---------- */
test('roughShare: linear, 50% at full burden, clamped', () => {
  assert.equal(T.roughShare(0), 0);
  assert.equal(T.roughShare(100), 0.5);
  assert.equal(T.roughShare(50), 0.25);
  assert.equal(T.roughShare(200), 0.5);
  assert.equal(T.roughShare(-10), 0);
});
test('redShare: quadratic, 25% at full burden', () => {
  assert.equal(T.redShare(0), 0);
  assert.equal(T.redShare(100), 0.25);
  assert.equal(T.redShare(50), 0.0625);
  assert.ok(T.redShare(20) < T.redShare(50));
  assert.equal(T.redShare(-5), 0);
  assert.equal(T.redShare(300), 0.25);
});

/* ---------- compare ---------- */
test('compare: baseline + five results on a 14-day span', () => {
  const cmp = T.compare({ dust: 3, mold: 1, smoke: 2, pollen: 1, outdoor: 150, cold: 3 });
  assert.equal(cmp.days, 14);
  assert.equal(cmp.results.length, 5);
  assert.ok(cmp.baseline > 0);
  assert.deepEqual(cmp.results.map(r => r.id), ['hepa', 'encase', 'seal', 'warmup', 'combo']);
});
test('compare: every step reports the full metric set', () => {
  const cmp = T.compare({ dust: 2 });
  cmp.results.forEach(r => {
    ['id', 'covers', 'burdenAfter', 'reductionPct', 'roughBeforeDays', 'roughAfterDays',
      'symptomFreeLift', 'redBeforeDays', 'redAfterDays', 'redDaysAvoided', 'redZoneReductionPct']
      .forEach(k => assert.ok(k in r, r.id + ' missing ' + k));
  });
});
test('NON-WORSENING invariant: no step raises burden on a grid of exposures', () => {
  const grid = [];
  for (let d = 0; d <= 3; d++) for (let s = 0; s <= 3; s++) for (let c = 0; c <= 7; c += 7) {
    grid.push({ dust: d, mold: d, smoke: s, pollen: s, outdoor: d * 150, cold: c });
  }
  grid.push(ZERO, ALL3, { outdoor: 500 }, { cold: 7 });
  grid.forEach(e => {
    const b0 = T.burden(e);
    T.interventions().forEach(iv => {
      const b1 = T.apply(e, iv.covers);
      assert.ok(b1 <= b0 + 1e-9, JSON.stringify(e) + ' ' + iv.id + ': ' + b1 + ' > ' + b0);
    });
    T.compare(e).results.forEach(r => {
      assert.ok(r.burdenAfter <= cmp0(e) + 1e-9, r.id);
      assert.ok(r.redAfterDays <= r.redBeforeDays + 1e-12, r.id);
      assert.ok(r.roughAfterDays <= r.roughBeforeDays + 1e-12, r.id);
      assert.ok(r.symptomFreeLift >= -1e-12, r.id);
      assert.ok(r.redDaysAvoided >= -1e-12, r.id);
    });
  });
  function cmp0(e) { return T.burden(e); }
});
test('compare: reduction percent is (before-after)/before exactly', () => {
  const e = { dust: 3 };
  const cmp = T.compare(e);
  const b0 = T.burden(e);
  cmp.results.forEach(r => {
    const exp = (b0 - r.burdenAfter) / b0 * 100;
    assert.ok(Math.abs(r.reductionPct - exp) < 1e-9, r.id);
  });
});
test('compare: symptomFreeLift is roughBefore minus roughAfter', () => {
  const cmp = T.compare({ dust: 2, smoke: 1 });
  cmp.results.forEach(r => {
    assert.ok(Math.abs(r.symptomFreeLift - (r.roughBeforeDays - r.roughAfterDays)) < 1e-12);
    assert.ok(Math.abs(r.redDaysAvoided - (r.redBeforeDays - r.redAfterDays)) < 1e-12);
  });
});
test('compare: redZoneReductionPct is percent of red days avoided', () => {
  const cmp = T.compare({ dust: 3, outdoor: 400 });
  cmp.results.forEach(r => {
    const exp = (r.redBeforeDays - r.redAfterDays) / r.redBeforeDays * 100;
    assert.ok(Math.abs(r.redZoneReductionPct - exp) < 1e-9);
  });
});
test('compare: combo gives the best or tied burden of the five', () => {
  [{ dust: 3 }, { smoke: 3, cold: 4 }, ALL3, { mold: 2, pollen: 2 }].forEach(e => {
    const cmp = T.compare(e);
    const combo = cmp.results.filter(r => r.id === 'combo')[0];
    cmp.results.forEach(r => assert.ok(combo.burdenAfter <= r.burdenAfter + 1e-9, r.id));
  });
});
test('compare: zero baseline -> all reductions null, lifts zero', () => {
  const cmp = T.compare(ZERO);
  assert.equal(cmp.baseline, 0);
  cmp.results.forEach(r => {
    assert.equal(r.reductionPct, null);
    assert.equal(r.redZoneReductionPct, null);
    assert.equal(r.symptomFreeLift, 0);
    assert.equal(r.burdenAfter, 0);
  });
});
test('compare: days span is configurable and rounds', () => {
  const cmp = T.compare({ dust: 3 }, 30);
  assert.equal(cmp.days, 30);
  const def = T.compare({ dust: 3 });
  cmp.results.forEach((r, i) => {
    assert.ok(Math.abs(r.roughBeforeDays - def.results[i].roughBeforeDays * (30 / 14)) < 1e-9);
  });
});
test('compare: junk exposure sanitizes to zero baseline', () => {
  const cmp = T.compare('junk');
  assert.equal(cmp.baseline, 0);
});
test('compare: exposure echoed back sanitized', () => {
  const cmp = T.compare({ dust: 9, cold: 99, outdoor: 999 });
  assert.equal(cmp.exposure.dust, 3); assert.equal(cmp.exposure.cold, 7); assert.equal(cmp.exposure.outdoor, 500);
});

/* ---------- presets ---------- */
test('three named presets exist and are valid exposures', () => {
  assert.deepEqual(Object.keys(T.PRESETS).sort(), ['dusty', 'mixed', 'smokeCold']);
  Object.keys(T.PRESETS).forEach(k => {
    const e = T.PRESETS[k];
    assert.deepEqual(T.sanitizeExposure(e), e, k + ' should already be clean');
    assert.ok(T.burden(e) > 0, k + ' should produce nonzero burden');
  });
});
test('preset smokeCold emphasizes smoke + outdoor + cold', () => {
  const p = T.PRESETS.smokeCold;
  assert.equal(p.smoke, 2); assert.ok(p.outdoor >= 100); assert.ok(p.cold >= 3);
});
test('each preset produces all five result rows', () => {
  Object.keys(T.PRESETS).forEach(k => {
    assert.equal(T.compare(T.PRESETS[k]).results.length, 5);
  });
});

/* ---------- i18n label coverage for the five steps ---------- */
test('every intervention id has a label key convention iv_<id>', () => {
  T.interventions().forEach(iv => assert.match(iv.id, /^[a-z]+$/));
});
