/* BreatheEasy: interactive what-if scenario lab (pure functions, no DOM, no network).
 *
 * Lets a user adjust hypothetical conditions for a day (ozone AQI, PM2.5 AQI, pollen level,
 * high temperature, humidity, whether yesterday was rough) and see what the trained model
 * would predict, with the same per-feature contribution breakdown the Insights tab uses.
 * Every number is computed by the same js/model.js engine; nothing is hard-coded.
 */
(function (root) {
  'use strict';
  var M = (typeof module !== 'undefined' && module.exports) ? require('./model.js') : root.BE_Model;

  /* Slider bounds for each scenario input. Pollen is 0..3 (none/low/moderate/high). */
  var BOUNDS = {
    aqiO3: { min: 0, max: 300, step: 1 },
    aqiPM25: { min: 0, max: 300, step: 1 },
    pollenLevel: { min: 0, max: 3, step: 1 },
    tempMaxF: { min: 20, max: 120, step: 1 },
    humidity: { min: 0, max: 100, step: 1 },
    prevBad: { min: 0, max: 1, step: 1 }
  };

  /** Clamp a raw scenario value into its bounds; null/undefined becomes the midpoint. */
  function clamp(key, value) {
    var b = BOUNDS[key];
    if (!b) return null;
    if (value == null || typeof value !== 'number' || !isFinite(value)) {
      return (b.min + b.max) / 2;
    }
    return Math.max(b.min, Math.min(b.max, Math.round(value / b.step) * b.step));
  }

  /** Build a sanitized scenario object from raw slider values. */
  function scenario(raw) {
    raw = raw || {};
    var out = {};
    Object.keys(BOUNDS).forEach(function (k) { out[k] = clamp(k, raw[k]); });
    return out;
  }

  /**
   * Run the trained model on a scenario. Returns null when the model is not ready.
   * Otherwise {p, band, contributions} exactly as model.predict returns, plus the
   * scenario that was used (after clamping).
   */
  function predict(trained, rawScenario) {
    if (!trained || trained.status !== 'ready') return null;
    var sc = scenario(rawScenario);
    var pred = M.predict(trained.model, sc);
    return {
      p: pred.p,
      band: M.band(pred.p),
      contributions: pred.contributions,
      scenario: sc
    };
  }

  var api = { BOUNDS: BOUNDS, clamp: clamp, scenario: scenario, predict: predict };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_WhatIf = api;
})(typeof window !== 'undefined' ? window : this);
