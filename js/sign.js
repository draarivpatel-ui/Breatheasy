/* BreatheEasy: SHA-256 signing, CSV-safe action-plan exports and URL-hash presets
 * (pure functions, no DOM, no network).
 *
 * Everything here is deterministic and offline:
 *   - sha256: a dependency-free FIPS 180-4 SHA-256, checked against the published
 *     known-answer vectors (including the million-'a' message) in the self-tests.
 *   - canon: canonical JSON (sorted keys, no whitespace) so a payload's digest is the
 *     same on every device and every run.
 *   - signed exports: JSON / CSV / Markdown carrying an integrity block with the
 *     payload's SHA-256, so a school nurse or caregiver can paste a file back and
 *     detect any edit ("tamper check"). This is an integrity check, not a signature
 *     in the legal sense, and the export says exactly that.
 *   - CSV cells are escaped per RFC 4180 AND formula-injection safe: a cell starting
 *     with = + - @ TAB or CR is prefixed with ' before quoting, so a hand-typed plan
 *     text can never become a spreadsheet formula.
 *   - #breathe= URL hash: a small preset (personal best, triggers, exposure inputs)
 *     encoded as base64url JSON for bookmarking. Decoding validates every field and
 *     refuses anything else.
 */
(function (root) {
  'use strict';

  /* ---------------- UTF-8 ---------------- */
  /** String -> UTF-8 byte array (no TextEncoder dependency). */
  function utf8(str) {
    var s = String(str), out = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 0x80) { out.push(c); continue; }
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xDC00 && c2 <= 0xDFFF) { c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00); i++; }
      }
      if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c < 0x10000) { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  /* ---------------- SHA-256 (FIPS 180-4) ---------------- */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  var H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  /** bytes (array of 0-255) -> hex digest. */
  function sha256Bytes(bytes) {
    var len = bytes.length, bitLen = len * 8;
    // padded message: data + 0x80 + zeros + 64-bit big-endian bit length
    var padLen = (len % 64 <= 55 ? 55 : 119) - (len % 64);
    var total = len + 1 + padLen + 8;
    var msg = new Uint8Array(total);
    msg.set(bytes);
    msg[len] = 0x80;
    var hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
    msg[total - 8] = (hi >>> 24) & 255; msg[total - 7] = (hi >>> 16) & 255; msg[total - 6] = (hi >>> 8) & 255; msg[total - 5] = hi & 255;
    msg[total - 4] = (lo >>> 24) & 255; msg[total - 3] = (lo >>> 16) & 255; msg[total - 2] = (lo >>> 8) & 255; msg[total - 1] = lo & 255;

    var H = H0.slice();
    var w = new Int32Array(64);
    for (var off = 0; off < total; off += 64) {
      var i;
      for (i = 0; i < 16; i++) {
        var j = off + i * 4;
        w[i] = ((msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3]) | 0;
      }
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var hex = '';
    for (var k = 0; k < 8; k++) hex += ('00000000' + (H[k] >>> 0).toString(16)).slice(-8);
    return hex;
  }

  /** String -> hex SHA-256 (UTF-8 encoded). */
  function sha256(s) { return sha256Bytes(utf8(s)); }

  /* ---------------- canonical JSON + integrity ---------------- */
  /** Deterministic stringify: object keys sorted, no whitespace, undefined dropped
   *  (in objects) or written as null (in arrays), matching JSON.stringify's rules.
   *  Iterative so a hostile pasted export cannot overflow the call stack; cyclic input is rejected. */
  function canon(root) {
    function primitive(v) {
      if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
      if (typeof v !== 'object' && typeof v !== 'function') return 'null';
      return null;
    }
    var direct = primitive(root);
    if (direct != null) return direct;
    var active = [], stack = [{ v: root, keys: null, i: 0, parts: null, prefix: '' }], answer = '';
    function emit(text) {
      var parent = stack[stack.length - 1];
      if (!parent) { answer = text; return; }
      parent.parts.push(parent.prefix + text);
      parent.prefix = '';
    }
    while (stack.length) {
      var fr = stack[stack.length - 1];
      if (fr.keys === null) {
        if (active.indexOf(fr.v) !== -1) throw new Error('cyclic input cannot be canonicalized');
        active.push(fr.v);
        if (Array.isArray(fr.v)) { fr.keys = true; fr.parts = []; }
        else {
          fr.keys = Object.keys(fr.v).filter(function (k) { return fr.v[k] !== undefined && typeof fr.v[k] !== 'function'; }).sort();
          fr.parts = [];
        }
      }
      if (fr.keys === true) {
        if (fr.i < fr.v.length) {
          var av = fr.v[fr.i++];
          if (av === undefined || typeof av === 'function') av = null;
          var ap = primitive(av);
          if (ap != null) emit(ap);
          else stack.push({ v: av, keys: null, i: 0, parts: null, prefix: '' });
          continue;
        }
        active.pop(); stack.pop();
        emit('[' + fr.parts.join(',') + ']');
        continue;
      }
      if (fr.i < fr.keys.length) {
        var key = fr.keys[fr.i++], ov = fr.v[key], op = primitive(ov);
        if (op != null) emit(JSON.stringify(key) + ':' + op);
        else {
          fr.prefix = JSON.stringify(key) + ':';
          stack.push({ v: ov, keys: null, i: 0, parts: null, prefix: '' });
        }
        continue;
      }
      active.pop(); stack.pop();
      emit('{' + fr.parts.join(',') + '}');
    }
    return answer;
  }

  var FORMAT = 'breatheeasy-signed-export', VERSION = 1;

  /** Wrap a payload with its SHA-256 integrity block. Deterministic. */
  function envelope(payload) {
    return { format: FORMAT, version: VERSION, payload: payload, integrity: { algo: 'SHA-256', canonical: 'json-sortkeys', value: sha256(canon(payload)) } };
  }

  /** Signed export as pretty JSON text. */
  function signedJson(payload) { return JSON.stringify(envelope(payload), null, 2) + '\n'; }

  /**
   * Re-check a signed export. Returns { ok, reason, expected, actual }.
   * reason: 'ok' | 'not_json' | 'not_export' | 'tampered'.
   */
  function verify(text) {
    var obj;
    try { obj = JSON.parse(String(text)); } catch (e) { return { ok: false, reason: 'not_json' }; }
    if (!obj || typeof obj !== 'object' || obj.format !== FORMAT || obj.version !== VERSION ||
        !obj.payload || typeof obj.payload !== 'object' ||
        !obj.integrity || typeof obj.integrity.value !== 'string' || !/^[0-9a-fA-F]{64}$/.test(obj.integrity.value)) {
      return { ok: false, reason: 'not_export' };
    }
    var actual = sha256(canon(obj.payload));
    return actual === obj.integrity.value.toLowerCase()
      ? { ok: true, reason: 'ok', expected: obj.integrity.value.toLowerCase(), actual: actual }
      : { ok: false, reason: 'tampered', expected: obj.integrity.value.toLowerCase(), actual: actual };
  }

  /* ---------------- CSV (RFC 4180 + formula-injection safe) ---------------- */
  var INJECTION = /^[\s\u0085\u180E\u200B\u200C\u200D\u2060\uFEFF]*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/;
  /** One cell: ' -prefix on a formula-leading char, then RFC 4180 quoting. */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (INJECTION.test(s)) s = "'" + s;
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvRow(cells) { return cells.map(csvCell).join(','); }
  function csv(rows) { return rows.map(csvRow).join('\r\n') + '\r\n'; }

  /* ---------------- action-plan payload + formats ---------------- */
  /**
   * Deterministic school/caregiver action-plan payload. `o`:
   *   { plan (user's doctor-written plan object), entries (check-in rows), trend (BE_Pef.trend
   *     result or null), generatedAt (ISO string), place (string) }
   * Only data is carried here - every label is added later by the formatter.
   */
  function buildPayload(o) {
    o = o || {};
    var p = o.plan && typeof o.plan === 'object' ? o.plan : {};
    var entries = (Array.isArray(o.entries) ? o.entries : []).map(function (e) {
      return { date: e.date, zone: e.zone, percent: e.percent == null ? null : e.percent,
        peakFlow: e.peakFlow == null ? null : e.peakFlow, peakFlowPM: e.peakFlowPM == null ? null : e.peakFlowPM,
        reliever: e.reliever === true };
    });
    return {
      format: 'breatheeasy-action-plan',
      version: 1,
      generatedAt: String(o.generatedAt || ''),
      place: typeof o.place === 'string' ? o.place : '',
      plan: {
        personalBest: p.personalBest == null ? null : p.personalBest,
        beforeExercise: typeof p.beforeExercise === 'string' ? p.beforeExercise : '',
        green: typeof p.green === 'string' ? p.green : '',
        yellow: typeof p.yellow === 'string' ? p.yellow : '',
        red: typeof p.red === 'string' ? p.red : '',
        doctorPhone: typeof p.doctorPhone === 'string' ? p.doctorPhone : '',
        triggers: Array.isArray(p.triggers) ? p.triggers.slice() : []
      },
      summary: {
        daysLogged: entries.length,
        zoneCounts: o.trend && o.trend.zoneCounts ? o.trend.zoneCounts : { green: 0, yellow: 0, red: 0 },
        meanDiurnalVariabilityPct: o.trend && o.trend.meanDiurnal != null ? o.trend.meanDiurnal : null,
        variabilityFlagged: o.trend ? o.trend.unstable === true : false
      },
      entries: entries
    };
  }

  /** Flat rows shared by the CSV and Markdown formats. */
  function payloadRows(payload) {
    var p = payload.plan, rows = [];
    rows.push(['record', 'field', 'value']);
    rows.push(['meta', 'format', payload.format]);
    rows.push(['meta', 'version', payload.version]);
    rows.push(['meta', 'generated_at', payload.generatedAt]);
    if (payload.place) rows.push(['meta', 'place', payload.place]);
    rows.push(['plan', 'personal_best_lmin', p.personalBest == null ? '' : p.personalBest]);
    if (p.personalBest != null) {
      var g = Math.ceil(p.personalBest * 0.8), y = Math.ceil(p.personalBest * 0.5);
      rows.push(['plan', 'green_zone_min_lmin', g]);
      rows.push(['plan', 'yellow_zone_min_lmin', y]);
    }
    rows.push(['plan', 'before_exercise', p.beforeExercise]);
    rows.push(['plan', 'green_zone_steps', p.green]);
    rows.push(['plan', 'yellow_zone_steps', p.yellow]);
    rows.push(['plan', 'red_zone_steps', p.red]);
    rows.push(['plan', 'doctor_phone', p.doctorPhone]);
    rows.push(['plan', 'triggers', p.triggers.join(' | ')]);
    rows.push(['summary', 'days_logged', payload.summary.daysLogged]);
    rows.push(['summary', 'green_days', payload.summary.zoneCounts.green]);
    rows.push(['summary', 'yellow_days', payload.summary.zoneCounts.yellow]);
    rows.push(['summary', 'red_days', payload.summary.zoneCounts.red]);
    if (payload.summary.meanDiurnalVariabilityPct != null) {
      rows.push(['summary', 'mean_diurnal_variability_pct', Math.round(payload.summary.meanDiurnalVariabilityPct * 10) / 10]);
    }
    rows.push(['summary', 'variability_flagged', payload.summary.variabilityFlagged ? 'true' : 'false']);
    return rows;
  }

  /** Signed CSV: metadata/plan rows, the daily log table, then the SHA-256 row. */
  function signedCsv(payload) {
    var rows = payloadRows(payload);
    rows.push(['day', 'date', 'zone', 'percent_of_best', 'peak_flow_am', 'peak_flow_pm', 'reliever_used']);
    payload.entries.forEach(function (e) {
      rows.push(['day', e.date, e.zone, e.percent == null ? '' : e.percent,
        e.peakFlow == null ? '' : e.peakFlow, e.peakFlowPM == null ? '' : e.peakFlowPM, e.reliever ? 'yes' : 'no']);
    });
    rows.push(['integrity', 'sha256_canonical_payload', sha256(canon(payload))]);
    rows.push(['integrity', 'note', 'Integrity check only - not a digital signature. Recompute the SHA-256 of the canonical payload to verify.']);
    return csv(rows);
  }

  /** Markdown-safe text: raw HTML stays inert, and link/emphasis/code markers cannot become active markup. */
  function mdText(v) {
    return String(v == null ? '' : v)
      .replace(/\\/g, '\\\\')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/([`*_\[\]|#])/g, '\\$1');
  }
  function mdInline(v) { return mdText(v).replace(/[\r\n]+/g, ' '); }

  /** Signed Markdown brief. `ui` supplies the translated labels from js/i18n.js. */
  function signedMarkdown(payload, ui) {
    ui = ui || {};
    var L = function (k, d) { return ui[k] != null ? ui[k] : d; };
    var p = payload.plan, out = [];
    out.push('# ' + L('md_title', 'BreatheEasy asthma action plan'));
    out.push('');
    out.push('- ' + L('md_generated', 'Generated') + ': ' + mdInline(payload.generatedAt));
    if (payload.place) out.push('- ' + L('md_place', 'Place') + ': ' + mdInline(payload.place));
    if (p.personalBest != null) {
      var g = Math.ceil(p.personalBest * 0.8), y = Math.ceil(p.personalBest * 0.5);
      out.push('- ' + L('md_best', 'Personal best peak flow') + ': ' + p.personalBest + ' L/min');
      out.push('- ' + L('md_zones', 'Zones') + ': ' + L('md_zone_green', 'green') + ' >= ' + g + ', ' +
        L('md_zone_yellow', 'yellow') + ' ' + y + '-' + (g - 1) + ', ' + L('md_zone_red', 'red') + ' < ' + y + ' L/min');
    }
    if (p.triggers.length) out.push('- ' + L('md_triggers', 'Triggers') + ': ' + p.triggers.map(mdInline).join(', '));
    if (p.doctorPhone) out.push('- ' + L('md_phone', "Doctor's phone") + ': ' + mdInline(p.doctorPhone));
    if (p.beforeExercise) out.push('- ' + L('md_before_ex', 'Before exercise') + ': ' + mdInline(p.beforeExercise));
    out.push('');
    [['green', 'md_green'], ['yellow', 'md_yellow'], ['red', 'md_red']].forEach(function (z) {
      if (p[z[0]]) { out.push('## ' + L(z[1], z[0] + ' zone')); out.push(''); out.push(mdText(p[z[0]])); out.push(''); }
    });
    out.push('## ' + L('md_log', 'Recent check-ins'));
    out.push('');
    var s = payload.summary;
    out.push('- ' + L('md_days', 'Days logged') + ': ' + s.daysLogged +
      ' (' + s.zoneCounts.green + ' ' + L('md_zone_green', 'green') + ', ' +
      s.zoneCounts.yellow + ' ' + L('md_zone_yellow', 'yellow') + ', ' +
      s.zoneCounts.red + ' ' + L('md_zone_red', 'red') + ')');
    if (s.meanDiurnalVariabilityPct != null) {
      out.push('- ' + L('md_variability', 'Mean diurnal peak-flow variability') + ': ' +
        (Math.round(s.meanDiurnalVariabilityPct * 10) / 10) + '%' +
        (s.variabilityFlagged ? ' - ' + L('md_flagged', 'flagged at or above 20%') : ''));
    }
    out.push('');
    out.push('| ' + L('md_col_date', 'Date') + ' | ' + L('md_col_zone', 'Zone') + ' | ' +
      L('md_col_pct', '% of best') + ' | ' + L('md_col_am', 'AM L/min') + ' | ' + L('md_col_pm', 'PM L/min') + ' |');
    out.push('|---|---|---|---|---|');
    payload.entries.forEach(function (e) {
      out.push('| ' + mdInline(e.date) + ' | ' + mdInline(e.zone) + ' | ' + (e.percent == null ? '' : e.percent) + ' | ' +
        (e.peakFlow == null ? '' : e.peakFlow) + ' | ' + (e.peakFlowPM == null ? '' : e.peakFlowPM) + ' |');
    });
    out.push('');
    out.push('---');
    out.push('');
    out.push(L('md_disclaimer', 'Educational export from BreatheEasy. Not medical advice; treatment steps come from the written plan the doctor gave. In an emergency call 911.'));
    out.push('');
    out.push(L('md_integrity', 'SHA-256 integrity check (not a digital signature)') + ': `' + sha256(canon(payload)) + '`');
    return out.join('\n') + '\n';
  }

  /* ---------------- #breathe= URL-hash presets ---------------- */
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  /** bytes -> base64url (no padding). */
  function b64urlEncode(bytes) {
    var out = '', i;
    for (i = 0; i + 2 < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
    }
    var rem = bytes.length - i;
    if (rem === 1) { var n1 = bytes[i] << 16; out += B64[(n1 >> 18) & 63] + B64[(n1 >> 12) & 63]; }
    else if (rem === 2) { var n2 = (bytes[i] << 16) | (bytes[i + 1] << 8); out += B64[(n2 >> 18) & 63] + B64[(n2 >> 12) & 63] + B64[(n2 >> 6) & 63]; }
    return out;
  }

  /** base64url -> bytes, or null on any invalid character/length. */
  function b64urlDecode(s) {
    if (typeof s !== 'string' || !s.length || s.length % 4 === 1) return null;
    var val = {};
    for (var i = 0; i < 64; i++) val[B64[i]] = i;
    var out = [], n = 0, bits = 0;
    for (var j = 0; j < s.length; j++) {
      var v = val[s[j]];
      if (v == null) return null;
      n = (n << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out.push((n >> bits) & 255); }
    }
    return out;
  }

  /** UTF-8 bytes -> string (round-trip of utf8()). Returns null on malformed input. */
  function utf8Decode(bytes) {
    var s = '', i = 0;
    while (i < bytes.length) {
      var c = bytes[i++];
      if (c < 0x80) { s += String.fromCharCode(c); continue; }
      var n, min, ch;
      if (c >= 0xC0 && c < 0xE0) { n = 1; ch = c & 31; min = 0x80; }
      else if (c >= 0xE0 && c < 0xF0) { n = 2; ch = c & 15; min = 0x800; }
      else if (c >= 0xF0 && c < 0xF8) { n = 3; ch = c & 7; min = 0x10000; }
      else return null;
      if (i + n > bytes.length) return null;
      for (var k = 0; k < n; k++, i++) {
        if ((bytes[i] & 0xC0) !== 0x80) return null;
        ch = (ch << 6) | (bytes[i] & 63);
      }
      if (ch < min || ch > 0x10FFFF || (ch >= 0xD800 && ch <= 0xDFFF)) return null;
      if (ch < 0x10000) s += String.fromCharCode(ch);
      else { ch -= 0x10000; s += String.fromCharCode(0xD800 + (ch >> 10), 0xDC00 + (ch & 1023)); }
    }
    return s;
  }

  /** Field-cleaner shared by encodePreset and decodePreset: keeps only known keys,
   *  coerces ranges, dedupes triggers. The token can never carry script or odd types. */
  function sanitizePreset(p) {
    var preset = p && typeof p === 'object' ? p : {};
    var clean = { v: 1 };
    var best = Math.round(Number(preset.best));
    if (isFinite(best) && best >= 50 && best <= 900) clean.best = best;
    if (Array.isArray(preset.triggers)) {
      var ok = ['ozone', 'smoke', 'pollen', 'heat', 'mold', 'cold'];
      clean.triggers = preset.triggers.filter(function (x, i, a) { return ok.indexOf(x) !== -1 && a.indexOf(x) === i; });
    }
    if (preset.exposure && typeof preset.exposure === 'object') {
      var lvl = function (v) { var n = Math.round(Number(v)); return isFinite(n) ? Math.min(3, Math.max(0, n)) : 0; };
      var aqi = Number(preset.exposure.outdoor), cold = Math.round(Number(preset.exposure.cold));
      clean.exposure = {
        dust: lvl(preset.exposure.dust), mold: lvl(preset.exposure.mold), smoke: lvl(preset.exposure.smoke), pollen: lvl(preset.exposure.pollen),
        outdoor: isFinite(aqi) ? Math.min(500, Math.max(0, aqi)) : 0,
        cold: isFinite(cold) ? Math.min(7, Math.max(0, cold)) : 0
      };
    }
    var pf = Math.round(Number(preset.pf)); if (isFinite(pf) && pf >= 50 && pf <= 900) clean.pf = pf;
    var pfm = Math.round(Number(preset.pfpm)); if (isFinite(pfm) && pfm >= 50 && pfm <= 900) clean.pfpm = pfm;
    return clean;
  }

  /**
   * A bookmarkable preset: { v:1, best, triggers, exposure, pf, pfpm } -> '#breathe=...'.
   * Fields are sanitized so the token stays small and can never carry script.
   */
  function encodePreset(preset) {
    return '#breathe=' + b64urlEncode(utf8(JSON.stringify(sanitizePreset(preset))));
  }

  /** '#breathe=...' | 'breathe=...' | bare token -> sanitized preset object, or null. */
  function decodePreset(hash) {
    var h = String(hash == null ? '' : hash).trim();
    if (h.charAt(0) === '#') h = h.slice(1);
    if (h.slice(0, 8) !== 'breathe=') return null;
    var bytes = b64urlDecode(h.slice(8));
    if (!bytes) return null;
    var text = utf8Decode(bytes);
    if (text == null) return null;
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return null; }
    if (!obj || typeof obj !== 'object' || obj.v !== 1) return null;
    return sanitizePreset(obj);
  }

  var api = {
    utf8: utf8, utf8Decode: utf8Decode, sha256Bytes: sha256Bytes, sha256: sha256, canon: canon,
    FORMAT: FORMAT, VERSION: VERSION, envelope: envelope, signedJson: signedJson, verify: verify,
    INJECTION: INJECTION, csvCell: csvCell, csvRow: csvRow, csv: csv,
    buildPayload: buildPayload, payloadRows: payloadRows, signedCsv: signedCsv, signedMarkdown: signedMarkdown,
    b64urlEncode: b64urlEncode, b64urlDecode: b64urlDecode, sanitizePreset: sanitizePreset, encodePreset: encodePreset, decodePreset: decodePreset
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_Sign = api;
})(typeof window !== 'undefined' ? window : this);
