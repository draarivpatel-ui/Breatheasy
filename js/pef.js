/* BreatheEasy: Peak Expiratory Flow (PEF) workbench (pure functions, no DOM).
 *
 * Zone cut-offs are the NHLBI Asthma Action Plan's (green >= 80 % of personal best,
 * yellow 50-79 %, red < 50 %) and come straight from js/zones.js so the meter, the
 * check-in and the export always agree.
 *
 * Diurnal variability is the standard daily peak-flow spread used on asthma diaries:
 *     (day max - day min) / day mean * 100 percent.
 * A day needs at least two readings (the app logs morning in `peakFlow` and an optional
 * evening reading in `peakFlowPM`). An average of 20 % or more is the usual flag for
 * unstable asthma control (GINA / NAEPP teaching), shown here as an EDUCATIONAL flag,
 * not a diagnosis.
 */
(function (root) {
  'use strict';
  var Z = (typeof module !== 'undefined' && module.exports) ? require('./zones.js') : root.BE_Zones;

  var TREND_DAYS = 14;
  var INSTABILITY_PCT = 20; // mean diurnal variability at or above this is flagged
  var READING_MIN = 50, READING_MAX = 900; // same bounds as the check-in form

  function isReading(v) {
    return typeof v === 'number' && isFinite(v) && v >= READING_MIN && v <= READING_MAX;
  }

  /** The day's peak-flow readings in log order: morning first, then evening. Invalids dropped. */
  function readingsOf(entry) {
    if (!entry || typeof entry !== 'object') return [];
    return [entry.peakFlow, entry.peakFlowPM].filter(isReading);
  }

  /** Diurnal variability for one set of same-day readings: (max-min)/mean*100.
   *  null when there are fewer than two usable readings or the mean is not positive. */
  function diurnalVariability(readings) {
    var v = (Array.isArray(readings) ? readings : []).filter(isReading);
    if (v.length < 2) return null;
    var mn = Math.min.apply(null, v), mx = Math.max.apply(null, v);
    var mean = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
    if (!(mean > 0)) return null;
    return (mx - mn) / mean * 100;
  }

  /** One trend-chart point for a logged day, or null when the day has no usable reading. */
  function dayPoint(entry, personalBest) {
    var r = readingsOf(entry);
    if (!r.length) return null;
    var best = Math.max.apply(null, r), low = Math.min.apply(null, r);
    var pct = Z.peakFlowPercent(best, personalBest);
    return {
      date: entry.date, am: isReading(entry.peakFlow) ? entry.peakFlow : null,
      pm: isReading(entry.peakFlowPM) ? entry.peakFlowPM : null,
      value: best, low: low, percent: pct, zone: Z.zoneFromPercent(pct),
      diurnal: diurnalVariability(r), synthetic: entry.synthetic === true
    };
  }

  /**
   * The last `days` logged days (oldest first), each with percent of personal best, zone,
   * and that day's diurnal variability. `entries` may be in any order; days without a
   * reading are skipped, and the same-day pair (AM/PM) stays together.
   * Returns { points, daysWithTwo, zoneCounts, meanPct, minPct, maxPct,
   *           meanDiurnal, maxDiurnal, unstable, daysFlagged }
   */
  function trend(entries, personalBest, days) {
    var list = (Array.isArray(entries) ? entries : [])
      .filter(function (e) { return e && typeof e.date === 'string'; })
      .slice()
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var pts = list.map(function (e) { return dayPoint(e, personalBest); }).filter(function (p) { return p !== null; });
    pts = pts.slice(-Math.max(1, days || TREND_DAYS));
    var zc = { green: 0, yellow: 0, red: 0 };
    var pcts = [], diurnals = [], two = 0, flagged = 0;
    pts.forEach(function (p) {
      if (p.zone && zc[p.zone] != null) zc[p.zone]++;
      if (p.percent != null) pcts.push(p.percent);
      if (p.diurnal != null) { diurnals.push(p.diurnal); two++; if (p.diurnal >= INSTABILITY_PCT) flagged++; }
    });
    var mean = function (a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; };
    var meanD = mean(diurnals);
    return {
      points: pts, daysWithTwo: two, zoneCounts: zc,
      meanPct: mean(pcts), minPct: pcts.length ? Math.min.apply(null, pcts) : null,
      maxPct: pcts.length ? Math.max.apply(null, pcts) : null,
      meanDiurnal: meanD,
      maxDiurnal: diurnals.length ? Math.max.apply(null, diurnals) : null,
      unstable: meanD != null && meanD >= INSTABILITY_PCT,
      daysFlagged: flagged
    };
  }

  /**
   * Live zone read-out for the workbench meter: percent of personal best, the NHLBI zone,
   * the personal-best thresholds, and the reading's place inside each band as a 0-1 fraction
   * (for the zone meter's needle). pct fractions are clamped to [0,1]; the needle caps at
   * 110 % of best so extreme readings stay on the bar instead of falling off it.
   */
  function meter(peakFlow, personalBest) {
    var pct = Z.peakFlowPercent(peakFlow, personalBest);
    var th = Z.thresholds(personalBest);
    var zone = Z.zoneFromPercent(pct);
    var frac = pct == null ? null : Math.min(1, Math.max(0, pct / 110));
    return { percent: pct, zone: zone, thresholds: th, frac: frac };
  }

  var api = {
    TREND_DAYS: TREND_DAYS, INSTABILITY_PCT: INSTABILITY_PCT, READING_MIN: READING_MIN, READING_MAX: READING_MAX,
    isReading: isReading, readingsOf: readingsOf, diurnalVariability: diurnalVariability,
    dayPoint: dayPoint, trend: trend, meter: meter
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_Pef = api;
})(typeof window !== 'undefined' ? window : this);
