// SHA-256 signing, canonical JSON, CSV safety, action-plan payload, URL-hash presets.
const test = require('node:test'); const assert = require('node:assert/strict');
const S = require('../js/sign.js');
const crypto = require('crypto');

/* ---------- UTF-8 ---------- */
test('utf8: ASCII round trip', () => {
  assert.deepEqual(S.utf8('abc'), [97, 98, 99]);
  assert.deepEqual(S.utf8(''), []);
  assert.deepEqual(S.utf8Decode([97, 98, 99]), 'abc');
});
test('utf8: multibyte chars match Buffer', () => {
  ['é', 'ñ', '中文', '日本語', 'Ñoño'].forEach(s => {
    assert.deepEqual(S.utf8(s), Array.from(Buffer.from(s, 'utf8')), s);
  });
});
test('utf8: emoji surrogate pair matches Buffer', () => {
  ['😀', '🫁', '💊'].forEach(s => assert.deepEqual(S.utf8(s), Array.from(Buffer.from(s, 'utf8'))));
});
test('utf8Decode: rejects malformed sequences', () => {
  assert.equal(S.utf8Decode([0x80]), null);          // stray continuation
  assert.equal(S.utf8Decode([0xC0, 0x80]), null);    // overlong
  assert.equal(S.utf8Decode([0xE0, 0x80]), null);    // truncated
  assert.equal(S.utf8Decode([0xF5, 0x80, 0x80, 0x80]), null); // out of range lead
  assert.equal(S.utf8Decode([0xED, 0xA0, 0x80]), null);       // surrogate half
});
test('utf8/utf8Decode round-trip on mixed content', () => {
  ['plan with ñ and 中文', 'line\nbreak\ttab', 'x'.repeat(500)].forEach(s => {
    assert.equal(S.utf8Decode(S.utf8(s)), s);
  });
});

/* ---------- SHA-256 (FIPS 180-4 known answers) ---------- */
const KAT = [
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
  ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
];
KAT.forEach(([msg, hex], i) => {
  test('sha256 FIPS 180-4 vector ' + i, () => assert.equal(S.sha256(msg), hex));
});
test('sha256 million-a vector', () => {
  assert.equal(S.sha256('a'.repeat(1000000)), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
});
test('sha256 matches node crypto on assorted inputs', () => {
  ['BreatheEasy', 'éñ中文', 'x'.repeat(9999), '{"a":1,"b":[2,3]}', '\x00\x01binary'].forEach(s => {
    assert.equal(S.sha256(s), crypto.createHash('sha256').update(s, 'utf8').digest('hex'), s.slice(0, 20));
  });
});
test('sha256: UTF-8 é matches Buffer digest', () => {
  assert.equal(S.sha256('é'), crypto.createHash('sha256').update('é', 'utf8').digest('hex'));
});
test('sha256: output is 64 lowercase hex chars', () => {
  assert.match(S.sha256('anything'), /^[0-9a-f]{64}$/);
});
test('sha256: avalanche - one bit change flips the digest', () => {
  assert.notEqual(S.sha256('abc'), S.sha256('abd'));
  assert.notEqual(S.sha256('abc'), S.sha256('abc '));
});

/* ---------- canon (canonical JSON) ---------- */
test('canon: primitives match JSON.stringify', () => {
  [null, 0, -1.5, 'txt', true, false].forEach(v => assert.equal(S.canon(v), JSON.stringify(v)));
});
test('canon: object keys sorted recursively', () => {
  assert.equal(S.canon({ b: 1, a: 2 }), '{"a":2,"b":1}');
  assert.equal(S.canon({ b: { d: 1, c: 2 }, a: [{ z: 1, y: 2 }] }), '{"a":[{"y":2,"z":1}],"b":{"c":2,"d":1}}');
});
test('canon: no whitespace anywhere', () => {
  assert.ok(!/ |\\n|\\t/.test(S.canon({ a: [1, 2], b: { c: 'x' } })));
});
test('canon: undefined dropped in objects, null in arrays (JSON.stringify rules)', () => {
  assert.equal(S.canon({ a: undefined, b: 1 }), '{"b":1}');
  assert.equal(S.canon([undefined, 1]), '[null,1]');
  assert.equal(S.canon({ f: function () {}, b: 1 }), '{"b":1}');
});
test('canon: key order does not change the digest', () => {
  assert.equal(S.canon({ x: 1, y: 2 }), S.canon({ y: 2, x: 1 }));
});
test('canon: unicode strings escaped identically to JSON.stringify', () => {
  assert.equal(S.canon({ t: 'é\u0001' }), JSON.stringify({ t: 'é\u0001' }));
});

/* ---------- envelope / signedJson / verify ---------- */
const plan = {
  personalBest: 400, green: 'Controller daily', yellow: 'Add rescue inhaler',
  red: '4 puffs now + call doctor', beforeExercise: '2 puffs before practice',
  doctorPhone: '555-0100', triggers: ['ozone', 'cold']
};
const entries = [
  { date: '2026-11-20', zone: 'yellow', percent: 72, peakFlow: 300, peakFlowPM: 290, reliever: true },
  { date: '2026-11-21', zone: 'green', percent: 95, peakFlow: 390, peakFlowPM: null, reliever: false }
];
const trendStub = { zoneCounts: { green: 1, yellow: 1, red: 0 }, meanDiurnal: 12.5, unstable: false };
function payload() {
  return S.buildPayload({ plan, entries, trend: trendStub, generatedAt: '2026-11-22T00:00:00.000Z', place: 'Denver' });
}

test('envelope: format, version, payload, integrity block', () => {
  const e = S.envelope(payload());
  assert.equal(e.format, 'breatheeasy-signed-export');
  assert.equal(e.version, 1);
  assert.equal(e.integrity.algo, 'SHA-256');
  assert.match(e.integrity.value, /^[0-9a-f]{64}$/);
  assert.equal(e.integrity.value, S.sha256(S.canon(e.payload)));
});
test('signedJson: parses back to the envelope and verifies ok', () => {
  const text = S.signedJson(payload());
  const obj = JSON.parse(text);
  assert.equal(obj.format, 'breatheeasy-signed-export');
  const r = S.verify(text);
  assert.equal(r.ok, true); assert.equal(r.reason, 'ok');
  assert.equal(r.expected, r.actual);
});
test('signedJson: deterministic for identical payload', () => {
  assert.equal(S.signedJson(payload()), S.signedJson(payload()));
});
test('verify: reason not_json for garbage', () => {
  ['not json', '{', '', '   '].forEach(t => {
    const r = S.verify(t); assert.equal(r.ok, false, t); assert.equal(r.reason, 'not_json', t);
  });
});
test('verify: valid JSON that is not an export is not_export', () => {
  ['[1,2]', '42', 'null', '"str"', 'true', '{}'].forEach(t => {
    assert.equal(S.verify(t).reason, 'not_export', t);
  });
});
test('verify: reason not_export for wrong shape', () => {
  [
    JSON.stringify({ format: 'other' }),
    JSON.stringify({ format: 'breatheeasy-signed-export', version: 2, payload: {}, integrity: { value: 'a'.repeat(64) } }),
    JSON.stringify({ format: 'breatheeasy-signed-export', version: 1, payload: {} }),
    JSON.stringify({ format: 'breatheeasy-signed-export', version: 1, payload: {}, integrity: { value: 'xyz' } }),
    JSON.stringify({ format: 'breatheeasy-signed-export', version: 1, payload: null, integrity: { value: 'a'.repeat(64) } }),
    JSON.stringify(payload()), // plain payload without the envelope
  ].forEach((t, i) => {
    const r = S.verify(t); assert.equal(r.ok, false, i); assert.equal(r.reason, 'not_export', i);
  });
});
test('verify: TAMPERED detection on every payload field', () => {
  const base = JSON.parse(S.signedJson(payload()));
  const tamper = (fn) => { const o = JSON.parse(JSON.stringify(base)); fn(o); return JSON.stringify(o); };
  const cases = [
    o => { o.payload.plan.personalBest = 999; },
    o => { o.payload.plan.red = 'rest at home'; },
    o => { o.payload.entries[0].zone = 'green'; },
    o => { o.payload.entries.push({ date: '2026-11-22', zone: 'green', percent: 100, peakFlow: 400, peakFlowPM: null, reliever: false }); },
    o => { o.payload.summary.zoneCounts.red = 5; },
    o => { o.payload.summary.daysLogged = 99; },
    o => { o.payload.generatedAt = '1999-01-01T00:00:00.000Z'; },
    o => { o.payload.place = 'Elsewhere'; },
    o => { delete o.payload.plan.triggers; },
    o => { o.payload.plan.doctorPhone = '911'; },
  ];
  cases.forEach((fn, i) => {
    const r = S.verify(tamper(fn));
    assert.equal(r.ok, false, 'case ' + i); assert.equal(r.reason, 'tampered', 'case ' + i);
    assert.equal(r.expected, base.integrity.value); assert.notEqual(r.actual, r.expected);
  });
});
test('verify: integrity block edits alone do not fool it', () => {
  const o = JSON.parse(S.signedJson(payload()));
  o.integrity.note = 'attacker note';
  // note is outside the payload, so the check still passes on the real digest
  assert.equal(S.verify(JSON.stringify(o)).ok, true);
  const o2 = JSON.parse(S.signedJson(payload()));
  o2.integrity.value = S.sha256(S.canon({ fake: 1 })); // wrong digest -> tampered
  const r = S.verify(JSON.stringify(o2));
  assert.equal(r.ok, false); assert.equal(r.reason, 'tampered');
});
test('verify: reordering JSON keys still verifies (canonical digest)', () => {
  const o = JSON.parse(S.signedJson(payload()));
  const reordered = JSON.stringify({ integrity: o.integrity, version: o.version, format: o.format, payload: o.payload });
  assert.equal(S.verify(reordered).ok, true);
});
test('verify: accepts uppercase hex in the stored digest', () => {
  const o = JSON.parse(S.signedJson(payload()));
  o.integrity.value = o.integrity.value.toUpperCase();
  assert.equal(S.verify(JSON.stringify(o)).ok, true);
});

/* ---------- CSV ---------- */
test('csvCell: plain values pass through', () => {
  assert.equal(S.csvCell('hello'), 'hello');
  assert.equal(S.csvCell(42), '42');
  assert.equal(S.csvCell(null), '');
  assert.equal(S.csvCell(undefined), '');
  assert.equal(S.csvCell(''), '');
});
test('csvCell: RFC 4180 quoting for commas, quotes, newlines', () => {
  assert.equal(S.csvCell('a,b'), '"a,b"');
  assert.equal(S.csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(S.csvCell('line\nbreak'), '"line\nbreak"');
  assert.equal(S.csvCell('a,b"c\nd'), '"a,b""c\nd"');
});
test('csvCell: formula-injection safe - leading = + - @ TAB CR', () => {
  assert.equal(S.csvCell('=1+1'), "'=1+1");
  assert.equal(S.csvCell('+cmd'), "'+cmd");
  assert.equal(S.csvCell('-2+3'), "'-2+3");
  assert.equal(S.csvCell('@sum(1)'), "'@sum(1)");
  assert.equal(S.csvCell('\t=cmd'), "'\t=cmd");
  assert.equal(S.csvCell('\r=x'), '"\'\r=x"'); // prefixed, then quoted because CR forces it
});
test('csvCell: injection char plus comma still quoted after prefix', () => {
  const out = S.csvCell('=x,y');
  assert.equal(out, '"\'=x,y"');
});
test('csvCell: full-width formula leads (U+FF1D/FF0B/FF0D/FF20) are quote-prefixed', () => {
  // Defense-in-depth: major spreadsheet apps do not execute full-width leads, but the audit
  // brief lists these codepoints, so they get the same leading-quote treatment as ASCII.
  assert.equal(S.csvCell('\uFF1D1+1'), "'\uFF1D1+1");       // full-width equals
  assert.equal(S.csvCell('\uFF0B1+1'), "'\uFF0B1+1");       // full-width plus
  assert.equal(S.csvCell('\uFF0D2.5'), "'\uFF0D2.5");       // full-width minus
  assert.equal(S.csvCell('\uFF20SUM(1)'), "'\uFF20SUM(1)"); // full-width at
  // Also behind leading whitespace / ZWSP / BOM, matching the ASCII behavior.
  assert.equal(S.csvCell(' \uFF1D1+1'), "' \uFF1D1+1");
  assert.equal(S.csvCell('\u200B\uFF1D1+1'), "'\u200B\uFF1D1+1");
  assert.equal(S.csvCell('\uFEFF\uFF0B1'), "'\uFEFF\uFF0B1");
});
test('csvRow/csv: rows joined by CRLF with trailing CRLF', () => {
  assert.equal(S.csvRow(['a', 'b']), 'a,b');
  const c = S.csv([['a', 'b'], ['c', 'd']]);
  assert.equal(c, 'a,b\r\nc,d\r\n');
  assert.ok(c.endsWith('\r\n'));
});
test('csv: no formula executes - dangerous cells start with apostrophe', () => {
  const rows = [['=HYPERLINK("http://evil")'], ['plan text'], ['-10+5'], ['@1'], ['+2*3'], ['\t=x']];
  const out = S.csv(rows);
  out.split('\r\n').filter(Boolean).forEach(line => {
    if (line.includes('HYPERLINK') || /^[-+=@\t]/.test(line) === false && line.startsWith("'")) {
      // prefixed cells begin with '
    }
  });
  const cells = out.split('\r\n').map(l => l.split(',')[0]).filter(Boolean);
  cells.forEach(cell => {
    assert.ok(!/^[=+\-@\t\r]/.test(cell), cell);
  });
});
test('INJECTION regex covers the documented chars', () => {
  ['=', '+', '-', '@', '\t', '\r'].forEach(ch => assert.ok(S.INJECTION.test(ch + 'x'), ch));
  assert.ok(!S.INJECTION.test('x='));
});

/* ---------- buildPayload ---------- */
test('buildPayload: carries plan, summary, entries in the stated shape', () => {
  const p = payload();
  assert.equal(p.format, 'breatheeasy-action-plan');
  assert.equal(p.version, 1);
  assert.equal(p.generatedAt, '2026-11-22T00:00:00.000Z');
  assert.equal(p.place, 'Denver');
  assert.equal(p.plan.personalBest, 400);
  assert.equal(p.plan.red, '4 puffs now + call doctor');
  assert.deepEqual(p.plan.triggers, ['ozone', 'cold']);
  assert.equal(p.summary.daysLogged, 2);
  assert.deepEqual(p.summary.zoneCounts, { green: 1, yellow: 1, red: 0 });
  assert.equal(p.summary.meanDiurnalVariabilityPct, 12.5);
  assert.equal(p.summary.variabilityFlagged, false);
});
test('buildPayload: entries keep only the exported fields', () => {
  const p = S.buildPayload({
    plan, trend: null, generatedAt: 'x', place: '',
    entries: [{ date: 'd', zone: 'green', percent: 90, peakFlow: 380, peakFlowPM: 370, reliever: true, secret: 'drop', symptoms: ['cough'] }]
  });
  const e = p.entries[0];
  assert.deepEqual(Object.keys(e).sort(), ['date', 'peakFlow', 'peakFlowPM', 'percent', 'reliever', 'zone'].sort());
  assert.equal(e.secret, undefined);
  assert.equal(e.reliever, true);
});
test('buildPayload: missing pieces become empty defaults', () => {
  const p = S.buildPayload({});
  assert.equal(p.plan.personalBest, null);
  assert.deepEqual(p.plan.triggers, []);
  assert.equal(p.summary.daysLogged, 0);
  assert.deepEqual(p.summary.zoneCounts, { green: 0, yellow: 0, red: 0 });
  assert.equal(p.summary.meanDiurnalVariabilityPct, null);
  assert.equal(p.summary.variabilityFlagged, false);
  assert.deepEqual(p.entries, []);
});
test('buildPayload: no trend -> zero summary but flagged=false', () => {
  const p = S.buildPayload({ plan, entries, trend: null, generatedAt: 'g', place: '' });
  assert.equal(p.summary.meanDiurnalVariabilityPct, null);
  assert.equal(p.summary.variabilityFlagged, false);
});
test('buildPayload: non-string plan fields become empty strings', () => {
  const p = S.buildPayload({ plan: { personalBest: 'x', green: 5, triggers: 'ozone' } });
  assert.equal(p.plan.green, '');
  assert.deepEqual(p.plan.triggers, []);
});
test('buildPayload: summary flagged when trend.unstable', () => {
  const p = S.buildPayload({ plan, entries, trend: { unstable: true, meanDiurnal: 22, zoneCounts: { green: 0, yellow: 0, red: 2 } } });
  assert.equal(p.summary.variabilityFlagged, true);
  assert.equal(p.summary.meanDiurnalVariabilityPct, 22);
});

/* ---------- payloadRows / signedCsv ---------- */
test('payloadRows: meta rows then plan rows then summary rows', () => {
  const rows = S.payloadRows(payload());
  assert.deepEqual(rows[0], ['record', 'field', 'value']);
  assert.ok(rows.some(r => r.join(',') === 'plan,personal_best_lmin,400'));
  assert.ok(rows.some(r => r.join(',') === 'plan,green_zone_min_lmin,320'));
  assert.ok(rows.some(r => r.join(',') === 'plan,yellow_zone_min_lmin,200'));
  assert.ok(rows.some(r => r.join(',') === 'summary,days_logged,2'));
  assert.ok(rows.some(r => r.join(',') === 'summary,mean_diurnal_variability_pct,12.5'));
  assert.ok(rows.some(r => r.join(',') === 'summary,variability_flagged,false'));
});
test('payloadRows: zone bounds derived from personal best by ceiling', () => {
  const rows = S.payloadRows(S.buildPayload({ plan: { personalBest: 451 }, entries: [], trend: null, generatedAt: '', place: '' }));
  assert.ok(rows.some(r => r.join(',') === 'plan,green_zone_min_lmin,361')); // ceil(451*.8)
  assert.ok(rows.some(r => r.join(',') === 'plan,yellow_zone_min_lmin,226')); // ceil(451*.5)
});
test('payloadRows: no personal best -> no zone-bound rows', () => {
  const rows = S.payloadRows(S.buildPayload({ plan: {}, entries: [], trend: null, generatedAt: '', place: '' }));
  assert.ok(!rows.some(r => r[1] === 'green_zone_min_lmin'));
});
test('signedCsv: header, day rows, integrity row, disclaimer row', () => {
  const c = S.signedCsv(payload());
  const lines = c.split('\r\n').filter(Boolean);
  assert.equal(lines[0], 'record,field,value');
  assert.ok(c.includes('day,date,zone,percent_of_best,peak_flow_am,peak_flow_pm,reliever_used'));
  assert.ok(c.includes('day,2026-11-20,yellow,72,300,290,yes'));
  assert.ok(c.includes('day,2026-11-21,green,95,390,,no'));
  assert.ok(/integrity,sha256_canonical_payload,[0-9a-f]{64}/.test(c));
  assert.ok(c.includes('Integrity check only - not a digital signature'));
  // the embedded hash equals the real payload digest
  const m = c.match(/integrity,sha256_canonical_payload,([0-9a-f]{64})/);
  assert.equal(m[1], S.sha256(S.canon(payload())));
});
test('signedCsv: plan text with commas/quotes/newlines escapes correctly', () => {
  const tricky = S.buildPayload({
    plan: { personalBest: 400, green: 'inhaler, spacer, "slow breaths"', red: 'step1\nstep2' },
    entries: [], trend: null, generatedAt: 'g', place: 'Town, CO'
  });
  const c = S.signedCsv(tricky);
  assert.ok(c.includes('"inhaler, spacer, ""slow breaths"""'));
  assert.ok(c.includes('"step1\nstep2"'));
  assert.ok(c.includes('meta,place,"Town, CO"'));
});
test('signedCsv: formula-looking plan text is injection-safe', () => {
  const tricky = S.buildPayload({ plan: { personalBest: 400, green: '=1+1', red: '-2+3', beforeExercise: '@x' }, entries: [], trend: null, generatedAt: 'g', place: '' });
  const c = S.signedCsv(tricky);
  assert.ok(c.includes("plan,green_zone_steps,'=1+1"));
  assert.ok(c.includes("plan,red_zone_steps,'-2+3"));
  assert.ok(c.includes("plan,before_exercise,'@x"));
});

/* ---------- signedMarkdown ---------- */
test('signedMarkdown: sections, zone bounds, entries table, integrity line', () => {
  const md = S.signedMarkdown(payload(), {});
  assert.ok(md.startsWith('# '));
  assert.ok(md.includes('320'));       // green min
  assert.ok(md.includes('319'));       // yellow top = greenMin-1
  assert.ok(md.includes('| 2026-11-20 | yellow | 72 | 300 | 290 |'));
  assert.ok(md.includes('| 2026-11-21 | green | 95 | 390 |  |'));
  const m = md.match(/`([0-9a-f]{64})`/);
  assert.equal(m[1], S.sha256(S.canon(payload())));
  assert.ok(/not a digital signature/i.test(md));
  assert.ok(md.includes('911'));
});
test('signedMarkdown: ui labels override the English defaults', () => {
  const md = S.signedMarkdown(payload(), { md_title: 'PLAN DE ACCIÓN', md_log: 'REGISTROS' });
  assert.ok(md.includes('# PLAN DE ACCIÓN'));
  assert.ok(md.includes('## REGISTROS'));
});
test('signedMarkdown: empty plan omits zone bounds but keeps disclaimer', () => {
  const md = S.signedMarkdown(S.buildPayload({ plan: {}, entries: [], trend: null, generatedAt: '', place: '' }), {});
  assert.ok(!md.includes('>='), 'no zone-bounds line without a personal best');
  assert.ok(/not a digital signature/i.test(md));
});
test('signedMarkdown: flagged variability shown when trend flags it', () => {
  const p = S.buildPayload({ plan, entries, trend: { unstable: true, meanDiurnal: 24.7, zoneCounts: { green: 1, yellow: 0, red: 1 } }, generatedAt: 'g', place: '' });
  const md = S.signedMarkdown(p, {});
  assert.ok(md.includes('24.7%') && /flagged/i.test(md));
});
test('signedMarkdown: zone bounds line lists all three zones', () => {
  const md = S.signedMarkdown(payload(), {});
  const zone = md.split('\n').filter(l => />=/.test(l) && /green|verde/i.test(l))[0] || '';
  assert.ok(zone.includes('320') && zone.includes('200') && zone.includes('319'), zone);
});

/* ---------- b64url ---------- */
test('b64url: round trip on arbitrary byte lengths', () => {
  for (let n = 1; n <= 20; n++) {
    const bytes = Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
    assert.deepEqual(S.b64urlDecode(S.b64urlEncode(bytes)), bytes, 'len ' + n);
  }
  assert.equal(S.b64urlEncode([]), '');
});
test('b64url: alphabet is URL safe (no + / =)', () => {
  const enc = S.b64urlEncode(S.utf8('{"v":1,"best":400,"triggers":["ozone","cold"]}'));
  assert.ok(!/[+/=]/.test(enc));
});
test('b64urlDecode: rejects invalid input', () => {
  assert.equal(S.b64urlDecode('!!!'), null);
  assert.equal(S.b64urlDecode('a'), null);      // length %4 == 1 impossible
  assert.equal(S.b64urlDecode(''), null);
  assert.equal(S.b64urlDecode(null), null);
  assert.equal(S.b64urlDecode(123), null);
});
test('b64urlDecode: ignores padding-free encodings of all lengths', () => {
  [1, 2, 3, 4, 5].forEach(n => {
    const bytes = Array.from({ length: n }, () => 65);
    assert.equal(S.b64urlDecode(S.b64urlEncode(bytes)).length, n);
  });
});

/* ---------- presets / URL hash ---------- */
test('encodePreset: #breathe= prefix, URL-safe payload', () => {
  const h = S.encodePreset({ best: 400 });
  assert.ok(h.indexOf('#breathe=') === 0);
  assert.ok(!/[+/=]/.test(h.slice(9)));
});
test('encode/decode round trip keeps all fields', () => {
  const p = { best: 400, triggers: ['ozone', 'cold'], exposure: { dust: 3, mold: 1, smoke: 0, pollen: 2, outdoor: 140, cold: 4 }, pf: 380, pfpm: 340 };
  const back = S.decodePreset(S.encodePreset(p));
  assert.equal(back.best, 400);
  assert.deepEqual(back.triggers, ['ozone', 'cold']);
  assert.equal(back.exposure.dust, 3); assert.equal(back.exposure.outdoor, 140); assert.equal(back.exposure.cold, 4);
  assert.equal(back.pf, 380); assert.equal(back.pfpm, 340);
  assert.equal(back.v, 1);
});
test('decodePreset: accepts bare token and #breathe= forms', () => {
  const h = S.encodePreset({ best: 400 });
  assert.equal(S.decodePreset(h).best, 400);
  assert.equal(S.decodePreset(h.slice(1)).best, 400);     // 'breathe=...'
});
test('decodePreset: refuses non-preset hashes', () => {
  assert.equal(S.decodePreset('#workbench'), null);
  assert.equal(S.decodePreset('#other=abc'), null);
  assert.equal(S.decodePreset(''), null);
  assert.equal(S.decodePreset(null), null);
  assert.equal(S.decodePreset(undefined), null);
  assert.equal(S.decodePreset('#breathe='), null);
  assert.equal(S.decodePreset('#breathe=%%%'), null);
});
test('decodePreset: refuses non-JSON and non-object payloads', () => {
  const enc = s => '#breathe=' + S.b64urlEncode(S.utf8(s));
  assert.equal(S.decodePreset(enc('not json')), null);
  assert.equal(S.decodePreset(enc('42')), null);
  assert.equal(S.decodePreset(enc('"str"')), null);
  assert.equal(S.decodePreset(enc('[1,2]')), null);
  assert.equal(S.decodePreset(enc('null')), null);
});
test('decodePreset: malformed utf8 inside token refused', () => {
  const tok = S.b64urlEncode([0xff, 0xfe, 0xfd]);
  assert.equal(S.decodePreset('#breathe=' + tok), null);
});
test('sanitizePreset: out-of-range fields dropped or clamped', () => {
  const c = S.sanitizePreset({ best: 49, pf: 1000, pfpm: -5 });
  assert.equal(c.best, undefined); assert.equal(c.pf, undefined); assert.equal(c.pfpm, undefined);
  const c2 = S.sanitizePreset({ best: 50, pf: 900 });
  assert.equal(c2.best, 50); assert.equal(c2.pf, 900);
});
test('sanitizePreset: only whitelisted triggers kept, deduped', () => {
  const c = S.sanitizePreset({ triggers: ['ozone', 'bogus', '<script>', 'cold', 'ozone'] });
  assert.deepEqual(c.triggers, ['ozone', 'cold']);
});
test('sanitizePreset: exposure channels clamped to model ranges', () => {
  const c = S.sanitizePreset({ exposure: { dust: 9, mold: -1, smoke: 'x', pollen: 2.6, outdoor: 999, cold: 20 } });
  assert.equal(c.exposure.dust, 3); assert.equal(c.exposure.mold, 0); assert.equal(c.exposure.smoke, 0);
  assert.equal(c.exposure.pollen, 3); assert.equal(c.exposure.outdoor, 500); assert.equal(c.exposure.cold, 7);
});
test('sanitizePreset: junk input returns minimal {v:1}', () => {
  assert.deepEqual(S.sanitizePreset(null), { v: 1 });
  assert.deepEqual(S.sanitizePreset('x'), { v: 1 });
  assert.deepEqual(S.sanitizePreset(42), { v: 1 });
  assert.deepEqual(S.sanitizePreset({}), { v: 1 });
});
test('decodePreset: crafted oversized values are sanitized, not trusted', () => {
  const tok = S.b64urlEncode(S.utf8(JSON.stringify({ v: 1, best: 99999, triggers: ['ozone', '<script>'], exposure: { dust: 99 }, pf: 1 })));
  const p = S.decodePreset('#breathe=' + tok);
  assert.equal(p.best, undefined);
  assert.deepEqual(p.triggers, ['ozone']);
  assert.equal(p.exposure.dust, 3);
  assert.equal(p.pf, undefined);
});
test('encodePreset: extra fields never enter the token', () => {
  const h = S.encodePreset({ best: 400, hack: 'alert(1)', nested: { a: 1 } });
  const p = S.decodePreset(h);
  assert.equal(p.hack, undefined); assert.equal(p.nested, undefined);
});
test('preset survives hash round-trip with unicode trigger names stripped', () => {
  const p = { best: 420, triggers: ['pollen'], exposure: { outdoor: 300 } };
  const back = S.decodePreset(S.encodePreset(p));
  assert.equal(back.best, 420);
  assert.equal(back.exposure.outdoor, 300);
});

/* ---------- constants ---------- */
test('exported format/version constants', () => {
  assert.equal(S.FORMAT, 'breatheeasy-signed-export');
  assert.equal(S.VERSION, 1);
});

test('csvCell: formula triggers behind whitespace and invisible Unicode are neutralized', () => {
  [' ', '\t', '\u00A0', '\u200B', '\uFEFF'].forEach(function (lead) {
    assert.ok(S.csvCell(lead + '=cmd').charAt(0) === "'", JSON.stringify(lead));
  });
});

test('canon: deep JSON cannot overflow the verifier stack', () => {
  const depth = 5000;
  const deep = '{"a":'.repeat(depth) + '0' + '}'.repeat(depth);
  const text = '{"format":"breatheeasy-signed-export","version":1,"payload":{"deep":' + deep + '},"integrity":{"value":"' + '0'.repeat(64) + '"}}';
  const r = S.verify(text);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'tampered');
});

test('canon: cyclic input is rejected without a stack overflow', () => {
  const x = {}; x.self = x;
  assert.throws(() => S.canon(x), /cyclic/i);
});

test('signedMarkdown: hostile plan text cannot become raw HTML or a Markdown link', () => {
  const p = S.buildPayload({ generatedAt: '2026-11-26T00:00:00.000Z', place: '<b>place</b>', plan: {
    personalBest: 400, beforeExercise: '<img src=x onerror=alert(1)>',
    green: '[click](javascript:alert(1))', yellow: '<script>alert(1)</script>', red: 'ok', doctorPhone: '<svg onload=alert(1)>', triggers: []
  }, entries: [], trend: null });
  const md = S.signedMarkdown(p);
  assert.ok(!md.includes('<img'), 'raw img tag');
  assert.ok(!md.includes('<script'), 'raw script tag');
  assert.ok(!md.includes('<svg'), 'raw svg tag');
  assert.ok(!md.includes('[click](javascript:'), 'active markdown link');
  assert.ok(md.includes('&lt;img'), 'img text is escaped');
  assert.ok(md.includes('\\[click\\]'), 'link brackets are escaped');
});
