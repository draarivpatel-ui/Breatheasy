/* BreatheEasy: JSON data import (pure functions, no DOM).
 *
 * The app exports a JSON copy of the plan and check-ins. This module reads that copy back
 * and validates every field with the same guards as js/store.js, so a hand-edited or
 * truncated file can never inject bad data. Returns {ok, state, error} where state is a
 * sanitized copy ready to merge, or error is an i18n key for the UI.
 */
(function (root) {
  'use strict';
  var ST = (typeof module !== 'undefined' && module.exports) ? require('./store.js') : root.BE_Store;

  /**
   * Parse and validate an imported JSON string.
   * Accepts the exact shape the app exports: {exportedAt, plan, entries}.
   * Also accepts a bare {plan, entries} without exportedAt for hand-made files.
   * Returns {ok: true, plan, entries} or {ok: false, error: '<i18n key>'}.
   */
  function parseImport(json, navLang, placeKeys) {
    var raw;
    try { raw = JSON.parse(json); }
    catch (e) { return { ok: false, error: 'import_not_json' }; }
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'import_not_object' };
    }
    // Must look like a BreatheEasy export: has plan or entries.
    if (!('plan' in raw) && !('entries' in raw)) {
      return { ok: false, error: 'import_not_export' };
    }
    // Reuse the store sanitizer: it already handles bad lang, bad place, bad rows, etc.
    var sanitized = ST.sanitize(raw, navLang, placeKeys);
    var entryCount = sanitized.entries.length;
    var rawEntryCount = Array.isArray(raw.entries) ? raw.entries.length : 0;
    return {
      ok: true,
      plan: sanitized.plan,
      entries: sanitized.entries,
      dropped: rawEntryCount - entryCount,
      lang: sanitized.lang
    };
  }

  var api = { parseImport: parseImport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_Import = api;
})(typeof window !== 'undefined' ? window : this);
