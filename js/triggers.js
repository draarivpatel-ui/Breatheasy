/* BreatheEasy: multi-trigger exposure comparator (pure functions, no DOM).
 *
 * A deliberately simple, fully deterministic EDUCATIONAL model. The user enters how much of
 * each common home/school trigger they live with; the app turns it into a composite "trigger
 * burden" index (0-100) and then shows what five standard mitigation steps would do to THAT
 * number under a stated, fixed mapping. Every reduction fraction below is a modeling choice,
 * written down here and in the UI - it is not measured clinical effect and the app never
 * presents it as one. No intervention can make the modeled burden worse.
 *
 * Model (all numbers fixed):
 *   channel burden   = exposure level mapped to 0-100 (level * 100/3 for a 0-3 scale,
 *                      cold-air days * 100/7, outdoor AQI capped at 200 -> /2)
 *   composite burden = mean of the six channel burdens
 *   intervention     = per-channel removal fractions; the combined package removes
 *                      1 - prod(1 - r_i) per channel (each step acts on what is left)
 *   rough-day share  = min(burden/100, 1) * 0.50     -> "full burden" means half the days rough
 *   red-zone share   = (burden/100)^2 * 0.25         -> quadratic: red needs high burden
 *   window           = 14 days (same span as the peak-flow trend)
 */
(function (root) {
  'use strict';

  var LEVEL_MAX = 3, COLD_MAX = 7, AQI_CAP = 200;
  var DAYS = 14, MAX_ROUGH_P = 0.5, MAX_RED_P = 0.25;

  var CHANNELS = [
    { key: 'dust', kind: 'level' },   // dust mites / indoor dust
    { key: 'mold', kind: 'level' },   // indoor dampness or visible mold
    { key: 'smoke', kind: 'level' },  // indoor smoke or aerosol exposure
    { key: 'pollen', kind: 'level' }, // pollen brought indoors / time outside at high count
    { key: 'outdoor', kind: 'aqi' },  // ambient air pollution (worst AQI of a typical day)
    { key: 'cold', kind: 'days' }     // days per week exercising in cold or very dry air
  ];
  var CHANNEL_KEYS = CHANNELS.map(function (c) { return c.key; });

  /* Five deterministic interventions. covers[channel] = fraction of that channel's
   * modeled burden the step removes. The "combo" entry is computed, not hand-written. */
  var INTERVENTIONS = [
    { id: 'hepa', covers: { dust: 0.45, mold: 0.20, smoke: 0.55, pollen: 0.30, outdoor: 0.25, cold: 0 } },
    { id: 'encase', covers: { dust: 0.65, mold: 0.35, smoke: 0, pollen: 0, outdoor: 0, cold: 0 } },
    { id: 'seal', covers: { dust: 0, mold: 0, smoke: 0.50, pollen: 0.15, outdoor: 0.45, cold: 0 } },
    { id: 'warmup', covers: { dust: 0, mold: 0, smoke: 0, pollen: 0, outdoor: 0, cold: 0.65 } }
  ];

  /** The combined package removes, per channel, 1 - product of the leftover fractions. */
  function comboCovers() {
    var out = {};
    CHANNEL_KEYS.forEach(function (k) {
      var left = 1;
      INTERVENTIONS.forEach(function (iv) { left *= 1 - (iv.covers[k] || 0); });
      out[k] = 1 - left;
    });
    return out;
  }

  function interventions() {
    return INTERVENTIONS.concat([{ id: 'combo', covers: comboCovers() }]);
  }

  /** Exposure level -> channel burden 0-100. Unknown channels and bad values give 0. */
  function channelBurden(key, value) {
    var ch = CHANNELS.filter(function (c) { return c.key === key; })[0];
    if (!ch || typeof value !== 'number' || !isFinite(value) || value < 0) return 0;
    if (ch.kind === 'aqi') return Math.min(AQI_CAP, Math.min(value, 500)) / AQI_CAP * 100;
    if (ch.kind === 'days') return Math.min(COLD_MAX, value) / COLD_MAX * 100;
    return Math.min(LEVEL_MAX, value) / LEVEL_MAX * 100;
  }

  /** A cleaned exposure the model can always score: levels 0-3 ints, aqi 0-500, cold 0-7. */
  function sanitizeExposure(raw) {
    var e = raw && typeof raw === 'object' ? raw : {};
    function level(v) { var n = Math.round(Number(v)); return isFinite(n) ? Math.min(LEVEL_MAX, Math.max(0, n)) : 0; }
    var aqi = Number(e.outdoor);
    var cold = Math.round(Number(e.cold));
    return {
      dust: level(e.dust), mold: level(e.mold), smoke: level(e.smoke), pollen: level(e.pollen),
      outdoor: isFinite(aqi) ? Math.min(500, Math.max(0, aqi)) : 0,
      cold: isFinite(cold) ? Math.min(COLD_MAX, Math.max(0, cold)) : 0
    };
  }

  /** Per-channel burdens plus the composite index (equal-weight mean). */
  function breakdown(exposure) {
    var e = sanitizeExposure(exposure), by = {}, sum = 0;
    CHANNEL_KEYS.forEach(function (k) { by[k] = channelBurden(k, e[k]); sum += by[k]; });
    return { burden: sum / CHANNEL_KEYS.length, byChannel: by, exposure: e };
  }

  /** Composite trigger burden 0-100. */
  function burden(exposure) { return breakdown(exposure).burden; }

  /** Burden after one intervention's per-channel removals (covers fractions clamped 0-1). */
  function apply(exposure, covers) {
    var e = sanitizeExposure(exposure), c = covers || {}, sum = 0;
    CHANNEL_KEYS.forEach(function (k) {
      var r = typeof c[k] === 'number' && isFinite(c[k]) ? Math.min(1, Math.max(0, c[k])) : 0;
      sum += channelBurden(k, e[k]) * (1 - r);
    });
    return sum / CHANNEL_KEYS.length;
  }

  /* Burden -> modeled rates. Kept as named functions so the mapping is explicit and testable. */
  function roughShare(b) { return Math.min(1, Math.max(0, b) / 100) * MAX_ROUGH_P; }
  function redShare(b) { var x = Math.min(1, Math.max(0, b) / 100); return x * x * MAX_RED_P; }

  /**
   * Baseline vs every intervention. Returns:
   *   { exposure, baseline, days, results: [{ id, covers, burdenAfter, reductionPct,
   *      roughBeforeDays, roughAfterDays, symptomFreeLift, redBeforeDays, redAfterDays,
   *      redDaysAvoided, redZoneReductionPct }] }
   * With a zero baseline every lift is 0 and the two percentage columns are null
   * (there is nothing to reduce); the UI says so instead of printing NaN.
   */
  function compare(exposure, days) {
    var span = typeof days === 'number' && days > 0 ? Math.round(days) : DAYS;
    var b0 = burden(exposure);
    var rough0 = roughShare(b0) * span, red0 = redShare(b0) * span;
    var results = interventions().map(function (iv) {
      var b1 = apply(exposure, iv.covers);
      var rough1 = roughShare(b1) * span, red1 = redShare(b1) * span;
      return {
        id: iv.id, covers: iv.covers, burdenAfter: b1,
        reductionPct: b0 > 0 ? (b0 - b1) / b0 * 100 : null,
        roughBeforeDays: rough0, roughAfterDays: rough1, symptomFreeLift: rough0 - rough1,
        redBeforeDays: red0, redAfterDays: red1, redDaysAvoided: red0 - red1,
        redZoneReductionPct: red0 > 0 ? (red0 - red1) / red0 * 100 : null
      };
    });
    return { exposure: sanitizeExposure(exposure), baseline: b0, days: span,
      roughDays: rough0, redDays: red0, results: results };
  }

  /* Labelled demo baselines for the preset buttons (SYNTHETIC examples, named in the UI). */
  var PRESETS = {
    dusty: { dust: 3, mold: 1, smoke: 0, pollen: 1, outdoor: 60, cold: 0 },
    smokeCold: { dust: 0, mold: 0, smoke: 2, pollen: 0, outdoor: 175, cold: 4 },
    mixed: { dust: 2, mold: 2, smoke: 1, pollen: 2, outdoor: 140, cold: 2 }
  };

  var api = {
    CHANNELS: CHANNELS, CHANNEL_KEYS: CHANNEL_KEYS, INTERVENTIONS: INTERVENTIONS,
    DAYS: DAYS, MAX_ROUGH_P: MAX_ROUGH_P, MAX_RED_P: MAX_RED_P,
    LEVEL_MAX: LEVEL_MAX, COLD_MAX: COLD_MAX, AQI_CAP: AQI_CAP, PRESETS: PRESETS,
    comboCovers: comboCovers, interventions: interventions, channelBurden: channelBurden,
    sanitizeExposure: sanitizeExposure, breakdown: breakdown, burden: burden, apply: apply,
    roughShare: roughShare, redShare: redShare, compare: compare
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_Triggers = api;
})(typeof window !== 'undefined' ? window : this);
