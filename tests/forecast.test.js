// Daily summaries from a real Open-Meteo response saved as a fixture (Denver CO, fetched 2026-10-10).
const test = require('node:test'); const assert = require('node:assert/strict');
const F = require('../js/forecast.js');
const aq = require('./fixtures/airquality-denver-2026-10-10.json');
const wx = require('./fixtures/weather-denver-2026-10-10.json');

test('URLs request the variables the app reads, with no API key', () => {
  const u = F.aqUrl(39.7392, -104.9903);
  assert.match(u, /^https:\/\/air-quality-api\.open-meteo\.com\/v1\/air-quality\?/);
  ['pm2_5', 'ozone', 'us_aqi', 'grass_pollen', 'ragweed_pollen', 'past_days=7', 'forecast_days=4'].forEach(s => assert.ok(u.includes(s), s));
  assert.ok(!/key=/i.test(u));
  const w = F.wxUrl(39.7392, -104.9903);
  ['temperature_2m_max', 'relative_humidity_2m_mean', 'temperature_unit=fahrenheit'].forEach(s => assert.ok(w.includes(s), s));
});
test('one summary per date; 11 days in fixture', () => {
  const days = F.dailyAirQuality(aq.hourly);
  assert.equal(days.length, 11);
  assert.equal(days[0].date, '2026-10-03');
  assert.ok(days.every(d => d.hours === 24));
});
test('2026-10-10: ozone-driven Unhealthy-for-Sensitive-Groups day', () => {
  const d = F.dailyAirQuality(aq.hourly).find(x => x.date === '2026-10-10');
  assert.equal(d.dominant, 'ozone');
  assert.equal(d.o3Period, 8);
  assert.equal(d.o3ppm, 0.082); // EPA truncation of the 8-h mean (0.0826 ppm), the value the AQI uses
  assert.equal(d.aqiO3, 140);
  assert.equal(d.aqi, 140);
  assert.equal(d.pm25, 18.1);
  assert.equal(d.aqiPM25, 68);
  assert.equal(d.openMeteoMaxAqi, 143);
  // our EPA-method daily AQI agrees with Open-Meteo's own hourly peak within a few points
  assert.ok(Math.abs(d.aqi - d.openMeteoMaxAqi) <= 5);
});
test('8-hour ozone window begins on the day and needs 6 of 8 valid hours', () => {
  const times = Array.from({ length: 30 }, (_, i) => `2026-01-0${i < 24 ? 1 : 2}T${String(i % 24).padStart(2, '0')}:00`);
  const oz = Array(30).fill(100);
  assert.equal(F.maxOzone8h(times, oz, '2026-01-01'), 100);
  const holes = oz.map((v, i) => (i % 8 < 3 ? null : v)); // only 5 of every 8 valid
  assert.equal(F.maxOzone8h(times, holes, '2026-01-01'), null);
});
test('extreme ozone uses the 1-hour EPA breakpoints instead of capping at 300', () => {
  const h = {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    pm2_5: Array(24).fill(0), ozone: Array(24).fill(805)
  };
  const d = F.dailyAirQuality(h)[0];
  assert.equal(d.o3ppm, 0.410);
  assert.equal(d.o3ppm1h, 0.410);
  assert.equal(d.o3Period, 1);
  assert.equal(d.aqiO3, 306);
  assert.equal(d.aqi, 306);
  assert.equal(d.dominant, 'ozone');
});
test('1-hour spike wins even when a lower 8-hour ozone mean is available', () => {
  const h = {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    ozone: Array(24).fill(100)
  };
  h.ozone[12] = 805;
  const d = F.dailyAirQuality(h)[0];
  assert.equal(d.o3ppm, 0.095);
  assert.equal(d.o3ppm1h, 0.410);
  assert.equal(d.o3Period, 1);
  assert.equal(d.aqiO3, 306);
  assert.equal(require('../js/aqi.js').aqiO3ppm1h(d.o3ppm1h), d.aqiO3);
});
test('8-hour ozone wins when both periods have an index', () => {
  const h = {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    ozone: Array(24).fill(400)
  };
  const d = F.dailyAirQuality(h)[0];
  const A = require('../js/aqi.js');
  assert.equal(d.o3Period, 8);
  assert.equal(d.aqiO3, A.aqiO3ppm(d.o3ppm));
  assert.ok(d.aqiO3 > A.aqiO3ppm1h(d.o3ppm1h));
});
test('equal ozone indices select the 8-hour period', () => {
  const h = {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    ozone: Array(24).fill(0.404 * 48000 / 24.45)
  };
  const d = F.dailyAirQuality(h)[0];
  const A = require('../js/aqi.js');
  assert.equal(A.aqiO3ppm(d.o3ppm), 300);
  assert.equal(A.aqiO3ppm1h(d.o3ppm1h), 300);
  assert.equal(d.o3Period, 8);
  assert.equal(d.aqiO3, 300);
});
test('1-hour ozone is labelled when no complete 8-hour window exists', () => {
  const h = {
    time: Array.from({ length: 6 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    ozone: Array(6).fill(805)
  };
  const d = F.dailyAirQuality(h)[0];
  assert.equal(d.o3ppm, null);
  assert.equal(d.o3ppm1h, 0.410);
  assert.equal(d.o3Period, 1);
  assert.equal(d.aqiO3, 306);
});
test('missing ozone has no selected averaging period', () => {
  const h = {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    ozone: Array(24).fill(null)
  };
  const d = F.dailyAirQuality(h)[0];
  assert.equal(d.o3Period, null);
  assert.equal(d.o3ppm, null);
  assert.equal(d.o3ppm1h, null);
  assert.equal(d.aqiO3, null);
});
test('zero PM2.5 still reports AQI 0 when ozone is missing', () => {
  const h = {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`),
    pm2_5: Array(24).fill(0),
    ozone: Array(24).fill(null)
  };
  const d = F.dailyAirQuality(h)[0];
  assert.equal(d.aqiPM25, 0);
  assert.equal(d.aqiO3, null);
  assert.equal(d.aqi, 0);
  assert.equal(d.dominant, 'pm25');
});
test('PM2.5 day needs at least 18 valid hours', () => {
  const h = { time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i).padStart(2, '0')}:00`), pm2_5: Array(24).fill(null), ozone: Array(24).fill(null) };
  for (let i = 0; i < 17; i++) h.pm2_5[i] = 20;
  assert.equal(F.dailyAirQuality(h)[0].pm25, null);
  h.pm2_5[17] = 20;
  assert.equal(F.dailyAirQuality(h)[0].pm25, 20);
});
test('North America has no Open-Meteo pollen: pollen stays null, not zero', () => {
  const days = F.mergeDays(F.dailyAirQuality(aq.hourly), wx.daily);
  assert.ok(days.every(d => d.pollen === null && d.pollenLevel === null));
});
test('pollen level uses National Allergy Bureau ranges per type', () => {
  assert.equal(F.pollenLevel(null), null);
  assert.equal(F.pollenLevel({ grass: 0 }), 0);
  assert.equal(F.pollenLevel({ grass: 4 }), 1);
  assert.equal(F.pollenLevel({ grass: 5 }), 2);
  assert.equal(F.pollenLevel({ grass: 20 }), 3);
  assert.equal(F.pollenLevel({ birch: 89 }), 2);
  assert.equal(F.pollenLevel({ birch: 90 }), 3);
  assert.equal(F.pollenLevel({ ragweed: 9, birch: 14 }), 1);
});
test('weather merges by date', () => {
  const d = F.mergeDays(F.dailyAirQuality(aq.hourly), wx.daily).find(x => x.date === '2026-10-11');
  assert.equal(d.tempMaxF, 92.5); assert.equal(d.humidity, 65);
});
test('load() parses both APIs and tolerates a weather failure', async () => {
  const fake = url => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(url.includes('air-quality') ? aq : { error: true, reason: 'boom' }) });
  const res = await F.load(39.7392, -104.9903, fake);
  assert.equal(res.days.length, 11); assert.equal(res.days[0].tempMaxF, null);
});
test('load() surfaces the API error reason (e.g. rate limit)', async () => {
  const fake = () => Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({ error: true, reason: 'Daily API request limit exceeded' }) });
  await assert.rejects(F.load(1, 2, fake), /limit exceeded/);
});

test('every day: the concentrations shown reproduce the AQI shown (EPA truncation, not rounding)', () => {
  const A = require('../js/aqi.js');
  const days = F.dailyAirQuality(aq.hourly);
  for (const d of days) {
    if (d.o3ppm != null) assert.equal(A.aqiO3ppm(d.o3ppm), d.aqiO3, d.date + ' ozone');
    if (d.pm25 != null) assert.equal(A.aqiPM25(d.pm25), d.aqiPM25, d.date + ' pm2.5');
    if (d.o3ppm != null) assert.equal(A.truncate(d.o3ppm, 3), d.o3ppm, d.date + ' ozone has at most 3 decimals');
  }
  const oct10 = days.find(x => x.date === '2026-10-10');
  // by hand, EPA 2024 table: (150-101)/(0.085-0.071) * (0.082-0.071) + 101 = 139.5 -> 140
  assert.equal(Math.round((49 / 0.014) * (oct10.o3ppm - 0.071) + 101), 140);
});
