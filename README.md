# BreatheEasy

**Live demo:** https://aariv.xyz/Breatheasy/ (GitHub Pages). Add `?demo=1` for the labelled synthetic demo, or run it locally in one command, see [Run it](#run-it).

BreatheEasy puts tomorrow's air forecast right next to your asthma action plan.

When a kid gets diagnosed with asthma, the doctor hands the family a paper **asthma action plan** with green, yellow, and red zones. Tomorrow's ozone, particle pollution, and pollen numbers live in a separate weather app. BreatheEasy puts them on one screen, so you can check the night before, while there is still time to move practice indoors or pack your pre-exercise inhaler.

AI coding tools wrote most of the code and tests under solo human direction. Every AQI calculation, forecast fallback, and check is deterministic and verified by the automated test suite.

![BreatheEasy Air tab: tomorrow's forecast for Denver, CO with an AQI of 140 in the Unhealthy for sensitive groups category, driven by ozone, with EPA's advice for people with asthma](docs/hero.png)

*The Air tab as it opens today, on the real Open-Meteo forecast for Denver, CO saved on 2026-10-10, with the app's clock set to the day before. Taken with headless Chromium on Dec 3, 2026.*

## Quick check for judges

1. **Search a city.** Open **https://aariv.xyz/Breatheasy/** and search any city on the Air tab. Tomorrow's AQI, the main pollutant, and EPA's advice for it appear on one card.
2. **Open the synthetic demo.** Tap **See it work on SYNTHETIC demo data** (or open `?demo=1`) to see the personal outlook on clearly labelled SYNTHETIC data. On the Insights tab, pick a logged day under **Explain a past day** to see what the model weighed for it. Switch **EN / ES** at the top.
3. **Open the Workbench.** In **Peak-flow zone check**, enter a personal best and a morning reading to see your zone on the meter, then tap **Run self-tests** in the same tab. Open **Verification** and tap **Run the full suite** to recompute the benchmark in your browser.

All four rows below were verified on Dec 3, 2026. The first row ran on Node v26.8.1.

| Check | Where it runs | Result |
|---|---|---|
| Unit and DOM tests | `npm test` | 461 passed, 0 failed |
| Headless-Chromium end-to-end checks | `python3 tests/e2e.py` (Playwright) | 192 passed, 0 failed |
| Benchmark checks | **Verification** tab, **Run the full suite** (`js/benchmark.js`) | 76 of 76 passed |
| In-page self-tests | **Workbench** tab, **Run self-tests** (`js/selftest.js`) | 50 of 50 passed |

To reproduce the first row (Node 18+; this installs the locked development dependency, jsdom, and nothing else):

```bash
git clone https://github.com/draarivpatel-ui/Breatheasy && cd Breatheasy
npm ci
npm test
```

The app itself has no dependencies. Every other suite is listed under [Tests](#tests).

### Screenshots

![Peak-flow zone check: a morning reading of 300 against a personal best of 400 puts the needle in the yellow zone at 75%](docs/workbench-zone.png)

***Peak-flow zone check** on the Workbench tab. A morning reading of 300 against a personal best of 400 is 75% of the personal best, which is the yellow zone at the NHLBI cut-offs of 80% and 50%.*

![Verification tab: 76 of 76 checks passed, with the held-out model score beside three reference baselines](docs/verification.png)

*The **Verification** tab after **Run the full suite**. All 76 checks pass on the device, and the held-out model score is shown against three reference baselines. The people and the days in that score are SYNTHETIC.*

![Explain a past day: the model's risk for one logged day on SYNTHETIC data, with each condition's push in log-odds](tests/screenshots/explain-day.png)

***Explain a past day** on the Insights tab, on SYNTHETIC demo data. Each bar shows how much one condition moved the model's estimate for that day. It shows what the model weighed, not what caused the day.*

![BreatheEasy at phone width with no signal, showing the forecast saved on the device](tests/screenshots/offline-mobile.png)

*Opened at phone width with no signal. The app keeps working and shows the forecast saved on this device, labelled with its age.*

## What it gives you

- **Tomorrow's air**: the day's U.S. AQI computed from the hourly forecast with EPA's own breakpoints, its category, and the pollutant driving it
- **What to do**: EPA's advice for that AQI level for people with asthma, right alongside **your doctor's own words** from your plan (for example, your pre-exercise step on an orange ozone day)
- **Your personal outlook**: a small logistic regression model that learns **on your device** which conditions tend to come before *your* rough days, and shows the math behind every prediction
- **Which zone you're in today**: a 20-second check-in (peak flow and/or symptoms) that sorts you into your plan's zone, shows that zone's steps, and puts a **Call 911** button in front of you on danger signs

It works in English and Spanish on phones and laptops. There is no account, no backend server, and no tracking; everything stays in your browser's `localStorage`.

Built for **unihacks** (theme: Health + Data), and extended since with the Workbench tab, signed exports, and the Verification suite.

> **Not medical advice.** BreatheEasy helps you follow the plan your doctor wrote. It does not diagnose, prescribe, or replace medical care. Trouble walking or talking from shortness of breath, or lips or fingernails that are blue, pale, or gray: call 911 (CDC Asthma Action Plan, 2024).

---

## Why I built this

- About **4.8 million U.S. children (6.7%)** have asthma right now, and **47.1%** of children with asthma had at least one asthma attack in the past 12 months ([CDC, Most Recent National Asthma Data, 2023 NHIS](https://www.cdc.gov/asthma/most_recent_national_asthma_data.htm)).
- The Denver-Aurora metro faces frequent bad ozone days. The American Lung Association's *State of the Air 2026* ranks it among the worst in the nation for ozone, and the Denver metro averaged dozens of weighted unhealthy ozone days per year in 2022 to 2024 ([ALA press release, Apr 21 2026](https://www.lung.org/media/press-releases/fy26-sota-colorado)).
- EPA lists **people with asthma** and **children and teenagers** among the groups most sensitive to ozone, and its advice for those days is literally "follow your asthma action plan and keep quick-relief medicine handy" ([EPA Air Quality Guide for Ozone](https://document.airnow.gov/air-quality-guide-for-ozone.pdf)).

The action plan sits in a kitchen drawer while the forecast sits on a weather website. BreatheEasy brings them together the evening before.

## How it works

1. **Forecast**: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (Copernicus CAMS model; free, no API key, CORS enabled) for hourly PM2.5, ozone, US AQI, and pollen; [Open-Meteo Weather API](https://open-meteo.com/en/docs) for daily high temperature and humidity. Both URLs were verified on 2026-10-10 for Denver, CO; the saved responses are the test fixtures. Any-city search uses the [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) (GeoNames data; verified 2026-10-11, saved "London" answer is a fixture).
2. **Daily AQI, EPA method** (`js/aqi.js`, `js/forecast.js`)
   - PM2.5: 24-hour mean (needs >= 18 of 24 hours), truncated to 0.1 µg/m³.
   - Ozone: highest 8-hour running mean among the 17 periods that start from 7 AM through 11 PM local time, EPA's 2015 data-handling rule (needs >= 6 of 8 hours), and the day's highest 1-hour concentration, converted µg/m³ to ppm at 25 °C (`ppb = µg/m³ × 24.45 / 48.00`), truncated to 0.001 ppm. Compute each available ozone index and select the higher (8-hour on a tie). The English and Spanish card shows the concentration and `1 h` or `8 h` period that produced that index.
   - Linear interpolation over the breakpoints in [40 CFR Part 58, App. G, Table 2](https://www.ecfr.gov/current/title-40/chapter-I/subchapter-C/part-58/appendix-Appendix%20G%20to%20Part%2058), including the **2024 PM2.5 update** (Good now ends at 9.0 µg/m³; [EPA fact sheet](https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf)). The day's AQI is the higher pollutant.
   - Cross-check: on the real 2026-10-10 Denver forecast, our method gives **140** (8-hour ozone 0.0826 ppm, truncated to 0.082 ppm as EPA requires; the app shows that 82 ppb so the AQI can be checked by hand); Open-Meteo's own peak hourly US AQI was **143**. The app shows both.
3. **Zones** (`js/zones.js`) follow the [NHLBI Asthma Action Plan (2020)](https://www.nhlbi.nih.gov/sites/default/files/publications/Asthma-Action-Plan-2020_rev_508.pdf): green >= 80 % of personal-best peak flow, yellow 50 to 79 %, red < 50 %; the plan's yellow and red symptom lists; the worse of peak flow and symptoms wins; the plan's danger signs trigger a 911 alert, worded as in the [CDC Asthma Action Plan (2024)](https://www.cdc.gov/asthma/action-plan/documents/asthma-action-plan-508.pdf): trouble walking *or* talking, or lips or fingernails that are blue, pale, or gray.
4. **Guidance** (`js/guidance.js`) picks lines from EPA's AQI guidance and NHLBI's trigger tips, plus the text **you** copied from your doctor's plan. The app never generates medication names, doses, or treatment steps.
5. **Pollen**: Open-Meteo's pollen forecast covers Europe only, so for U.S. locations the app says so plainly and lets you log a local health department daily count when you check in. Where grain counts exist they are bucketed with the National Allergy Bureau ranges (tree 15/90/1500, grass 5/20/200, weed 10/50/500 grains/m³; [table](https://forsyth.cc/eap/air_quality/pollen.aspx)).

## How the model works, and what it doesn't do

`js/model.js` is an **L2-regularised logistic regression** trained **in the browser** by gradient descent on your own check-ins. Nothing leaves the device.

- **Label:** a day is "rough" if your check-in put you in the yellow or red zone.
- **Features:** that day's ozone AQI, PM2.5 AQI, pollen level, high temperature, humidity, and whether the day before was rough. Features are standardised; missing values are imputed at the mean, so they contribute exactly zero.
- **Explainable:** every prediction is broken into per-feature contributions (weight × standardised value) that add up exactly to the model's logit, so "Why tomorrow looks high" lists the real reasons. The Insights tab shows the learned weights as a bar chart plus an accessible table.
- **Waits for enough data:** it refuses to predict until it has **14 days with at least 3 rough and 3 good days**. It reports accuracy on the **most recent 25 % of days it never trained on**, next to the "always guess the most common answer" baseline.
- **Calibrated, and checked on SYNTHETIC data where the truth is known.** `js/validate.js` makes up 12 people (seeds 101 to 112), 200 days each, with the same hidden pattern, trains the model on their logged days and scores it **only on the 100 days that come after** (no peeking at the future). The Insights tab draws the results, tagged SYNTHETIC, with a data table behind each chart:
  - **Reliability plot (calibration)** after 60 logged days, 1,200 held-out days: when the model says 0 to 20 % / 20 to 40 % / 40 to 60 % / 60 to 80 % / 80 to 100 %, the share of days that were actually rough is 14 % / 25 % / 42 % / 73 % / 89 % (its average prediction in those bins: 15 / 31 / 50 / 70 / 88 %). Expected calibration error **3.8 percentage points**; it said 57 % on average and 55 % of days were rough. It runs slightly high in the middle bins.
  - **Brier score** (lower is better) on those held-out days: **0.172**, vs. **0.252** for guessing each person's usual rate every day and **0.157** for the best possible score (the generator's own hidden probabilities).
  - **Sensitivity to the number of logged days:**

    | Logged days | 14 | 21 | 30 | 45 | 60 | 90 |
    |---|---|---|---|---|---|---|
    | Model right | 62 % | 70 % | 72 % | 73 % | 75 % | 75 % |
    | Always guess the common answer | 49 % | 49 % | 51 % | 56 % | 52 % | 53 % |
    | Brier | 0.252 | 0.195 | 0.184 | 0.179 | 0.172 | 0.171 |

    Best possible with the hidden pattern: 77 % / Brier 0.157. At 14 days, 1 of the 12 people had too few rough or good days, so the model waited (as it does in the app). Two weeks is a weak model; about three to four weeks is where it settles.
  - These numbers show the method works **when a pattern exists**. Real logs can be noisier, depend on triggers the app does not measure, or have no pattern at all. It is not a clinical validation.
- **Explain any past day.** Pick any logged day (or tap *Explain* in Recent check-ins) to see the starting point (an average day in that log), each condition's push in log-odds with its odds multiplier (for example "Pollen level: High ▲ ×3.02 odds"), and the result. It also shows what a model trained **only on the days before** that one would have said, so you can see whether it would have seen the day coming. The text says it shows what the model weighed, not what caused the day.
- **Demo data is synthetic and labelled.** *Load synthetic demo data* (or `?demo=1`) generates 75 made-up days from a seeded random process in `js/demo.js` in which the invented person reacts to ozone, pollen, and heat but not humidity. A dashed banner says SYNTHETIC whenever it is shown. On that data the model ranks pollen and ozone as the top two links and scores 84 % held-out accuracy vs. a 68 % baseline (19 held-out days; Brier 0.12). That shows the pipeline works; it says nothing about real patients.
- **Not a medical device.** It finds associations in one person's log; links are not proof of cause, and the risk bands (low < 35 % <= elevated < 60 % <= high) are a design choice, not clinical thresholds.

## Features

- Tomorrow card with AQI badge in EPA colors, category, main pollutant, ozone ppb, PM2.5 µg/m³, pollen, high temperature
- 4-day strip (today + 3)
- Locations: Denver, Minneapolis, Seattle, device geolocation, or **any city in the world** by name (Open-Meteo Geocoding API, free, no key; biggest matches first, up to 5 choices; the choice is remembered on this device). The AQI is always computed with the U.S. EPA method, wherever the city is
- **One-tap model preview**: on a first visit the personal-outlook box on the Air card offers *See it work on SYNTHETIC demo data*, so the model's outlook appears right on tomorrow's card (with a purple SYNTHETIC tag) without opening Insights; *Remove demo data* in Insights takes it away
- Daily check-in to zone, % of personal best, your plan's steps for that zone, 911 / doctor call buttons
- **Workbench - PEF zone meter**: morning and optional evening peak-flow readings against your personal best at the exact NHLBI cut-offs (green >= 80 %, yellow 50 to 79 %, red < 50 %), a needle meter, your plan's text for the zone you land in, and one tap to copy both readings into today's check-in
- **Workbench - 14-day trend**: an SVG chart of the last 14 logged days with green / yellow / red bands, the 80 % and 50 % threshold lines, AM/PM points, per-day **diurnal variability** ((day high - day low) / day mean; a mean of 20 % or more is flagged as a teaching rule of thumb, not a diagnosis), zone counts, and an accessible table mirroring the chart
- **Workbench - trigger-exposure comparator**: rate six exposure channels (dust, mold, smoke, pollen, outdoor AQI, cold-air exercise days) or tap a preset (dusty bedroom, smoke + cold soccer, mixed home + city) and compare five mitigation steps (HEPA purifier, encasements + humidity, smoke-day seal + MERV-13, warmup + cold-air covering, combined package) on modeled burden cut, extra symptom-free days, and red-zone risk cut. The combined step uses a residual-product formula and can never do worse than any single step. Clearly labelled as an educational model, not a measured clinical effect
- **Signed action-plan exports**: JSON / CSV / Markdown bundles for a school nurse or caregiver carrying the plan, zone bounds, recent check-ins, and the trigger comparison, with a SHA-256 integrity value over the canonical payload. The CSV escapes formula-injection leading characters, Markdown user text is inert, and deeply nested or cyclic data cannot crash canonicalization. An in-page verifier replays the hash and reports OK, TAMPERED, invalid JSON, or unsigned file (integrity check only - not a legal digital signature)
- **Bookmarkable presets**: one tap writes a `#breathe=` URL hash carrying the workbench inputs (personal best, AM/PM readings, exposures, triggers); the link restores them on open, with every field sanitised and a visible note on success or a bad link
- **In-page self-tests**: *Run self-tests* in the Workbench recomputes 50 checks live - exact 80 % / 50 % zone boundaries, the diurnal formula, the mitigation non-worsening sweep, FIPS 180-4 SHA-256 known-answer vectors (including the million-`a` vector), CSV-injection escaping, sign / tamper round-trips, and URL-hash round-trips - grouped in seven cards with per-check detail
- My plan: personal best (with the zone cut-offs computed live), green / yellow / red text, pre-exercise medicine, doctor's phone, known triggers
- Insights: model status, explanation for tomorrow, learned weights, held-out evaluation with Brier score, recent history
- **Explain a past day**: feature-by-feature breakdown for any logged day, plus what the model would have said using only earlier days
- **How much can you trust it?** SYNTHETIC calibration (reliability plot + Brier) and a sensitivity curve of accuracy vs. number of logged days
- **Installable and offline (PWA)**: `manifest.webmanifest` + `sw.js`. Add it to the home screen; with no signal it still opens, your plan, check-ins, and insights all work, and a forecast saved in the last 3 hours is shown with a "You're offline" note and its age. An older forecast is not shown: the app says there is no air-quality data until it can reach Open-Meteo again. Cache-busting: `node scripts/stamp.js` writes a content hash into `sw.js` and every `?v=` in `index.html`, so each deploy gets fresh URLs and a fresh cache (old caches are deleted; a unit test fails if the stamp is stale). Pages are network-first; the forecast APIs are never cached by the service worker
- **Slow or no network**: every Open-Meteo request gives up after 8 seconds (AbortController, plus a timer so a stuck request can never hang the app). On a timeout the last good forecast for that place stays on screen with a plain EN/ES note ("Open-Meteo didn't answer within 8 seconds. Showing the last good forecast (as of 40 min ago)."); offline gets "You're offline" with the same age label. Both go through the same per-place cache as the 429 fallback (`js/fccache.js`).
- **Rate limits and outages (429)**: `js/fccache.js` keeps the last good forecast for each place in `localStorage`. For 30 minutes it is reused without a new request (Refresh forces one), which also keeps the app under Open-Meteo's rate limit. If Open-Meteo returns 429 or fails, the saved answer is shown for up to 3 hours with an honest "as of N min ago" label ("de hace N min" in Spanish). Past 3 hours, or with nothing saved, the app says plainly that there is no air-quality data right now, and it never shows another city's forecast.
- **Add to calendar** (.ics all-day event for tomorrow with the plan text) and **Print plan**
- **Share with coach or nurse**: one tap turns tomorrow's card into a plain-text note (date, place, AQI and category, the EPA/NHLBI lines, the user's own pre-exercise text, the not-medical-advice and 911 lines). Uses the phone's share sheet when there is one, otherwise copies to the clipboard; the note stays on screen to edit first
- When there is no pollen forecast (all U.S. locations), a pollen level logged in today's check-in is carried to tomorrow's card and the model's explanation, and labelled "today's logged count" so it is never mistaken for a forecast
- English / Español (all UI strings; a test checks every key and placeholder, and that no English is copied into the Spanish strings apart from proper nouns and URLs; the e2e run checks the city-search, SYNTHETIC demo, 8 s timeout, offline and saved-forecast messages in Spanish at 390 px). Spanish medical terms follow the CDC *Plan de acción para el control del asma* (sibilancias, dificultad para respirar, alivio rápido, signos de peligro, mejor puntuación), NHLBI's Spanish asthma pages (opresión en el pecho, desencadenantes) and AirNow español for AQI categories (Insalubre para grupos sensibles / Insalubre / Muy insalubre); a test guards against the retired terms. An open share note re-writes itself when you switch language, unless you have edited it.
- Export data as JSON; import it back on any device with full field validation; delete everything in one tap
- **What-if scenario lab** (Insights tab): drag sliders for ozone AQI, PM2.5 AQI, pollen, temperature, humidity, and yesterday's zone to see the model's predicted risk and per-feature contributions update live
- **First-run onboarding checklist**: a dismissible 3-step guide (enter personal best, copy plan zones, log first check-in) that auto-checks steps as you complete them
- Clear error when the forecast cannot load (e.g. Open-Meteo's daily rate limit), with the last saved forecast kept

## Tech

- Plain **HTML, CSS and JavaScript** (classic scripts). No framework, no build step, no backend, no API keys, no tracking.
- On-device machine learning: a hand-written logistic regression in `js/model.js` (no ML library), trained in the browser on the user's own check-ins.
- **PWA**: `manifest.webmanifest` + `sw.js` for install and offline use; `scripts/stamp.js` for cache-busting.
- Data in `localStorage` only; JSON export and one-tap delete.
- Tests: Node's built-in test runner (`node --test`) and Playwright driving headless Chromium.

## Accessibility

Semantic landmarks and headings, skip link, every control labelled, live regions for results, color never the only signal (every AQI color carries its category name; every zone its name), touch targets at least 44 px tall on buttons, tabs, form fields, and city search (the inline "Call 911" link and the small "Explain" buttons are at least 40 px; the e2e run checks every button is >= 40 px and the search controls >= 44 px), visible focus rings, `prefers-reduced-motion` respected, `lang` switches with the language, chart mirrored by a data table for screen readers. Mobile-first and tested at 390 px.

> **Maintainer note:** if the live link 404s, GitHub Pages is not enabled yet. In the repo go to Settings > Pages > Build and deployment > Source: Deploy from a branch > `main` / `(root)` > Save. It goes live in about a minute.

## Run it

It is a static site: open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000   # then http://localhost:8000
```

Useful URL parameters: `?demo=1` loads the labelled synthetic demo; `?today=YYYY-MM-DD` pins "today" (used by the tests).

## Tests

Last verified Dec 3, 2026 on Node v26.8.1: **461/461 unit and DOM tests passing, 0 failures** (`node --test tests/*.test.js`), and **192/192 headless-Chromium checks passing** (`python3 tests/e2e.py`). The Workbench suites hold 240 of those tests: `tests/pef.test.js` (zone boundaries, meter, trend, diurnal variability), `tests/triggers.test.js` (exposure sanitation, burden model, mitigation presets, non-worsening invariant), `tests/sign.test.js` (SHA-256 KATs, canonical JSON, CSV injection escaping, export formats, base64url hash presets), `tests/selftest.test.js` (the in-page self-test engine), `tests/workbench.test.js` (HTML / i18n / wiring integration) and `tests/store-pef.test.js` (`peakFlowPM` sanitization). The top-3 feature suite (`tests/top3-features.test.js`) adds 31 tests covering JSON import round-trips and edge cases, what-if scenario clamping and prediction, onboarding UI presence, and EN/ES key parity for all new strings.

The ozone averaging regressions add 6 Node tests (461 total) and 20 browser checks (192 e2e total), covering the selected period, 8-hour ties, 1-hour spikes, extreme ozone, missing 8-hour windows, missing ozone, a zero-PM2.5 day with missing ozone, English and Spanish card text, and saved-forecast reloads.

```bash
npm ci                                               # locked jsdom development dependency; no runtime dependencies
node --test tests/*.test.js                          # 461 unit + DOM tests: the Workbench suites (PEF zones, 14-day trend, diurnal variability, trigger comparator, SHA-256 KATs incl. the million-a vector, canonical JSON, CSV-injection escaping, signed exports, base64url hash presets, the self-test engine, workbench wiring, peakFlowPM saved-data guards), the top-3 feature suite (`tests/top3-features.test.js`: JSON import, what-if lab, onboarding, i18n parity), the deterministic benchmark / validation suite (`tests/benchmark.test.js`, 25 checks), AQI math (incl. every worked example in EPA's AQI Technical Assistance Document), zones, forecast parsing, 8 s Open-Meteo timeout (AbortController), per-place forecast cache (429 / timeout fallback, 30 min / 3 h limits, EN/ES "as of" labels), model, explain-a-day, SYNTHETIC calibration + sensitivity, PWA manifest / service worker / cache-busting stamp, guidance, i18n, .ics (UTF-8 byte folding at 75 octets, EN/ES), share note, city search (URL, ranking, labels, same-looking places told apart by county or coordinates), EN/ES key parity (same keys and placeholders, no English copied into Spanish), EN/ES "Why BreatheEasy" parity (same model inputs as js/model.js, same numbers and links), and every number quoted on the submitted Devpost page re-computed from the code (tests/devpost-claims.test.js), and a table of saved data from an older or hand-edited copy (js/store.js: a string, a list, an unknown language or place, bad diary rows dropped one by one, impossible ?today= dates), and the link preview (Open Graph + large Twitter card with a real 1280x800 screenshot), and every relative link in this README resolves to a file in the repo (tests/readme-paths.test.js)
CHROMIUM_PATH=/usr/bin/chromium python3 tests/e2e.py # 192 headless-Chromium checks (pip install playwright)
CHROMIUM_PATH=/usr/bin/chromium python3 tests/axe_states.py # 220 checks: axe-core 0 violations in 11 states (first load, demo, check-in errors/saved, plan errors/saved, city results/not found/search down, forecast 429, offline) x 390/1280 px x EN/ES, again after switching language mid-flow
CHROMIUM_PATH=/usr/bin/chromium python3 tests/axe_baseline.py # 10 checks: WCAG 2.2 AA + best-practice axe-core guard at 360/1280 px, incl. target-size (WCAG 2.5.8, off by default in axe): fails only on a serious/critical violation not in the Oct 12, 2026 audit baseline
CHROMIUM_PATH=/usr/bin/chromium python3 tests/lang_flash.py # 14 checks: a Spanish user (saved choice or browser language) never sees the English page flash before js/app.js runs; 3 s fail-safe; corrupt saved data can't hide the page
CHROMIUM_PATH=/usr/bin/chromium python3 tests/edge.py # 60 checks at 390 px, EN/ES: peak flow 49/901/410.5/-5/1e3/0 and personal best 0/49/901/99999 refused with a message (box marked, nothing saved), 50/900/blank accepted; tomorrow's check-in refused; the error, "Plan saved", the check-in result and "All data deleted" all re-worded when you switch language
CHROMIUM_PATH=/usr/bin/chromium python3 tests/saved_state.py # 48 checks at 390 px: 14 broken saved copies (not JSON, a string, lang 'fr', unknown place, diary as an object, bad rows + 1 good ...), a broken demo diary and 4 impossible ?today= dates -> no script error, forecast card renders, good rows kept, the next check-in saves into a clean copy
CHROMIUM_PATH=/usr/bin/chromium python3 tests/print_test.py # 42 checks: Print plan on ONE Letter page in English and Spanish (plain, SYNTHETIC demo, long personal plan + every trigger), with the place, AQI, 911 line, SYNTHETIC label and the user's own words, and no on-screen controls (needs pdfinfo/pdftotext)
node scripts/stamp.js                                # after any change to app files: refresh the cache-busting hash
LIVE=1 CHROMIUM_PATH=/usr/bin/chromium python3 tests/e2e.py   # also hits the real Open-Meteo APIs once
```

- Unit tests use EPA's own worked examples from the [AQI Technical Assistance Document](https://document.airnow.gov/technical-assistance-document-for-the-reporting-of-daily-air-quailty.pdf) (8-h ozone 0.07853333 ppm gives AQI 126; ozone 0.078 ppm + PM2.5 35.9 µg/m³ gives 126 and 102, AQI 126 with ozone as the main pollutant), the 17-period 8-hour ozone rule, every breakpoint edge, and the saved real Open-Meteo response.
- The e2e test routes Open-Meteo calls to the fixtures and checks real flows: tomorrow's AQI 140 / orange card, the user's pre-exercise text appearing on a USG day, check-in zones (75 % gives yellow, danger sign gives red + 911), demo model recovering the planted pattern, .ics download, the coach/nurse share note, the labelled logged-pollen carry-over, Spanish, persistence across reload, labels and accessible names, no horizontal overflow at 390 px, 40 px+ touch targets, no JS errors, no network calls except Open-Meteo, and the API-failure message. It also checks the explain-a-day view (8 rows, odds multipliers, the "before" prediction, Explain buttons), the Workbench (80 % and 50 % zone boundaries, the 14-day trend SVG + screen-reader table, comparator presets and the combined package's biggest cut, signed JSON/CSV/Markdown downloads, SHA-256 verify + TAMPERED detection, `#breathe=` bookmark restore after a real reload, and the 50-check self-test runner), the SYNTHETIC trust card (reliability plot, 6-size sensitivity table, Brier line), and, over a local http server, the installable/offline flow: manifest served, service worker in control, one cache named with the current hash, no forecast API cached, and an offline reload that still renders tomorrow's card with the offline note. A 429 section answers Open-Meteo with "rate limit exceeded" after a good load and checks the saved forecast stays on screen labelled "as of 45 min ago" / "de hace 45 min", then that a 3 h 15 min old copy is dropped for a clear no-data message. A slow/offline section holds the Open-Meteo requests unanswered and checks the app gives up after about 8 s, keeps the saved forecast on screen with "didn't answer within 8 seconds" / "no respondió en 8 segundos" and its age, shows a no-data message naming the timeout when nothing is saved, recovers on Refresh, and with the network cut answers at once with the "You're offline" / "sin conexión" note while keeping the last result.

## Verification and benchmarks (Nov 15)

The **Verification** tab is a real, interactive benchmark suite, not a static claim. Click **Run the full suite** and the same pure engine (`js/benchmark.js`) that `node --test tests/benchmark.test.js` runs recomputes 76 checks in the browser and shows the result, group by group, with the numbers in accessible tables and a decorative bar chart.

- **Golden vectors (65 checks)**: EPA AQI breakpoints, NHLBI zone cut-offs, calendar-date and saved-state guards, and forecast parsing are compared with independently pinned expected values. AQI vectors must match **exactly**; a mutation in any engine breaks a named check.
- **Held-out model score (11 checks)**: on 1,200 SYNTHETIC days that come after the training window, accuracy is 75.1% against 51.7% for always guessing the common answer; Brier 0.172 against 0.252 for the base-rate guess and 0.157 for the best possible score. Three reference baselines, not one.
- **Explicit failure conditions**: calibration error at or above 6 points, Brier not beating climatology by 0.03, accuracy not clearing the combined uncertainty band, or a score drifting past its pinned tolerance fails the suite.
- **Uncertainty bounds**: the 95 percent binomial band on accuracy is plus or minus 2.8 points; the combined win margin is 5.3 points. A baseline win only counts when the gap clears that margin (it is 23.3 points here).
- **Comparison with the prior base**: metrics are pinned to the Nov 14, 2026 release with per-metric tolerances, so a regression is visible even when every check still passes.
- **Shareable view**: **Copy report** and **Download report (TXT)** export the same deterministic plain-text summary; the full text is also on the page in a keyboard-focusable region, and the print stylesheet keeps the report legible on Letter paper.
- **Accessible and responsive**: every control is a real button, the result is a polite status region, the detail toggle uses `aria-expanded` / `aria-controls`, every number appears twice (bar and table), and the 375 px layout stacks buttons and wraps any long label with `overflow-wrap: anywhere`.

The suite is deterministic (same code, same numbers, every run), uses no clock reads, no network calls and no user data, and is explicitly scoped to published thresholds and SYNTHETIC data. It is an engineering check, not a clinical validation.

## Files

```
index.html          markup (EN + ES about text)
styles.css          styles, mobile-first, print stylesheet
js/aqi.js           EPA AQI breakpoints + math
js/forecast.js      Open-Meteo fetch + daily EPA-method summaries
js/fccache.js       per-place forecast cache: 30 min fresh, 3 h fallback on 429/outage, "as of" age
js/zones.js         NHLBI action-plan zones
js/store.js         saved-data guard: an older or hand-edited copy is cleaned up on load, never trusted as-is
js/guidance.js      which cited guidance lines apply
js/model.js         on-device logistic regression + explanations + evaluation
js/demo.js          seeded SYNTHETIC demo generator
js/validate.js      SYNTHETIC model check: reliability, Brier, sensitivity to logged days
js/benchmark.js     deterministic benchmark / validation suite: golden vectors, baseline comparisons, failure bounds
js/pef.js           Workbench PEF engine: zone meter, 14-day trend, diurnal variability
js/triggers.js      trigger-exposure comparator: burden model, mitigation steps, presets
js/sign.js          pure-JS UTF-8 + SHA-256, canonical signed exports, CSV escaping, #breathe= presets
js/selftest.js      in-page self-test runner: boundaries, formulas, invariants, SHA-256 KATs
DEVPOST_UPGRADE.md  prior base vs Nov 15 enhancements (counts are the Nov 15, 2026 snapshot)
DEVPOST_SUBMISSION.md  paste-ready Devpost text, with the same verified numbers as this README
sw.js               service worker (offline, cache-busting by content hash)
manifest.webmanifest, icons/   install metadata + app icons
scripts/stamp.js    writes the content hash into sw.js and index.html
js/ics.js           calendar export
js/share.js         plain-text note for a coach / school nurse
js/places.js        any-city search (Open-Meteo Geocoding): URL, ranking, labels
js/i18n.js          English / Spanish strings
js/store.js         saved-data guard: an older or hand-edited copy is cleaned up on load, never trusted as-is
js/import.js        JSON data import: parse, validate, and sanitize exported copies
js/whatif.js        what-if scenario lab: clamp inputs, run the model, return contributions
js/app.js           UI wiring, localStorage
tests/              node unit tests, Playwright e2e, real API fixtures
```

## Limits

- Forecasts are model estimates (CAMS via Open-Meteo, ~11 km grid), not monitor readings. Official local forecasts and Ozone Action Days: [AirNow](https://www.airnow.gov/).
- EPA defines no 8-hour ozone breakpoint above 0.200 ppm or AQI above 300. The app also computes the 1-hour ozone AQI and selects the higher available index, so extreme ozone can reach Hazardous (301+) rather than being capped at 300. For example, 0.410 ppm over 1 hour gives AQI 306; the card shows `410 ppb, 1 h`. PM2.5 above 325.4 µg/m³ follows EPA's rule and keeps rising past 500 instead of stopping there.
- No U.S. pollen forecast from a free, keyless, CORS-enabled source; pollen is user-logged for U.S. locations.
- The model is only as good as the check-ins; with sparse logs it stays silent. Its calibration and sensitivity numbers come from SYNTHETIC people with a planted pattern, not from patients.
- Offline, the app shows a forecast saved on this device only if it is under 3 hours old; it cannot get a new forecast without a connection, and after 3 hours it shows no forecast at all rather than a stale one.
- If a data source is down, the app says so instead of guessing.
- Your plan and check-ins live only in this browser's `localStorage`. On Safari (iPhone, iPad, Mac), WebKit deletes a site's LocalStorage and service-worker cache "after seven days of Safari use without user interaction on the site" ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)), so a week without opening BreatheEasy in Safari can erase the log the model learns from. Adding it to the Home Screen avoids this (WebKit does not expect Home Screen web apps to be affected). **Export my data (JSON)** saves a copy and **Import data (JSON)** restores it on any device, with every field validated by the same guards that clean up older saved copies.
- BreatheEasy is information, not clinical advice. Follow your own asthma action plan and clinician.

## Data sources

- **Forecast:** Open-Meteo Air Quality API (Copernicus CAMS: hourly PM2.5, ozone, US AQI, pollen in Europe) and Open-Meteo Weather API (daily high temperature, humidity). Free, keyless, called straight from the browser.
- **Pollen in the U.S.:** logged by the user from a local health department daily count (no free U.S. pollen forecast exists).
- **Rules:** EPA AQI breakpoints and guidance, NHLBI Asthma Action Plan zones, CDC Spanish asthma terms.
- **Model data:** only the user's own check-ins, on their device. Demo and calibration data are SYNTHETIC and labelled.

## Sources

- NHLBI, [Asthma Action Plan](https://www.nhlbi.nih.gov/resources/asthma-action-plan-2020) (Dec 2020, NIH Pub. No. 20-HL-5251)
- CDC, [Most Recent National Asthma Data](https://www.cdc.gov/asthma/most_recent_national_asthma_data.htm) (2023 NHIS; page updated Oct 6 2026)
- American Lung Association, [State of the Air 2026 - Colorado](https://www.lung.org/media/press-releases/fy26-sota-colorado)
- U.S. EPA, [40 CFR Part 58 App. G](https://www.ecfr.gov/current/title-40/chapter-I/subchapter-C/part-58/appendix-Appendix%20G%20to%20Part%2058) (Table 2 breakpoints as revised by 89 FR 16403, Mar 6 2024, in force May 6 2024; eCFR text current as of Oct 8 2026, re-read Oct 12 2026: PM2.5 and 8-hour ozone rows match `js/aqi.js` exactly), [AQI Basics](https://www.airnow.gov/aqi/aqi-basics/), [Air Quality Guide for Ozone](https://document.airnow.gov/air-quality-guide-for-ozone.pdf), [2024 PM AQI fact sheet](https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf)
- Local health department pollen counts (no free U.S. pollen forecast exists)
- Open-Meteo, [Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (data: Copernicus CAMS, CC BY 4.0) and [Weather API](https://open-meteo.com/en/docs)

## Third-party licences

BreatheEasy ships no third-party code or fonts (system fonts only). What it does use from others, with licence and source (checked Oct 13, 2026):

| What | How BreatheEasy uses it | Licence | Source |
|---|---|---|---|
| Open-Meteo Air Quality and Weather APIs (air-quality data from Copernicus CAMS) | live forecast; saved responses in tests/fixtures/ for the tests | CC BY 4.0; the app names and links Open-Meteo next to the forecast, in English and Spanish, as the licence asks | https://open-meteo.com/en/licence |
| Open-Meteo Geocoding API (place names from GeoNames) | city search | GeoNames data, CC BY 4.0 | https://www.geonames.org/ |
| EPA AQI breakpoints (40 CFR Part 58 App. G) | AQI math in `js/aqi.js` | U.S. federal regulation text, public domain | linked under **Sources** |
| NHLBI and CDC asthma action plans, CDC Spanish terms | zone wording follows them; the plans are linked, not copied | U.S. government works | linked under **Sources** |

Test tooling only (runs in CI, never shipped to users): Playwright (Apache-2.0) and axe-core (MPL-2.0).

## License

MIT License.
