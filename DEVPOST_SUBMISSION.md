# BreatheEasy Devpost submission text

Paste-ready sections for the Devpost project page. Every number in this file was verified on Dec 3, 2026 and matches the README. The table at the end shows where each number comes from. Rerun the commands in that table before pasting if the code changes.

Before you paste, read the first-person paragraphs and make them yours. This file does not name the event you are submitting to, and the repository has no recorded demo video yet, so add both in the Devpost form.

## Tagline

Tomorrow's air forecast next to your asthma action plan, on your device.

## Inspiration

When a child is diagnosed with asthma, the doctor hands the family a paper asthma action plan with green, yellow, and red zones. Tomorrow's ozone, particle pollution, and pollen numbers sit in a separate weather app. The plan stays in a drawer while the forecast stays on a website, and the evening before is when a family could still move practice indoors or pack a pre-exercise inhaler.

The problem is well documented. The American Lung Association's *State of the Air 2026* ranks the Denver-Aurora metro area among the worst in the nation for ozone pollution. The Denver metro averaged dozens of unhealthy ozone days per year over 2022 to 2024. EPA lists people with asthma among the groups most sensitive to ozone.

BreatheEasy connects the plan and the forecast. It started in October 2026. The Workbench tab, signed exports, and the Verification suite were added in November 2026.

## What it does

BreatheEasy is a static web app that puts tomorrow's air forecast next to the asthma action plan a doctor already wrote.

- **Air.** The app computes tomorrow's U.S. AQI from the hourly forecast with EPA's own breakpoints, names the pollutant driving it, and shows EPA's advice for that level beside the user's own plan text, such as a pre-exercise step.
- **Check in.** A peak-flow reading and any symptoms take about 20 seconds to enter. They sort the user into the green, yellow, or red zone of their plan at the NHLBI cut-offs of 80% and 50% of personal best, show that zone's steps, and put a Call 911 button in front of the user on danger signs.
- **Insights.** A small logistic regression trains on the user's own check-ins, in the browser. It explains each prediction as a list of contributions that add up exactly to the model's log-odds, and it waits for 14 logged days with some good and some rough days before it predicts.
- **Workbench.** A peak-flow zone meter, a 14-day trend, a trigger-exposure comparator, signed exports with an in-page integrity check, and 50 self-tests that run on the page.
- **Verification.** A 76-check benchmark recomputed on the device, with every result shown in a table.
- **What-if lab.** Drag sliders for tomorrow's conditions and watch the model's risk prediction and per-feature contributions update live.
- **Data portability.** Export a JSON copy and import it back on any device, with every field validated against the same guards that clean up older saved data.
- **Onboarding.** A dismissible 3-step checklist guides new users through entering their personal best, copying their plan zones, and logging their first check-in.

It works in English and Spanish, on phones and laptops. There is no account, no backend server, no API key, and no tracking. Plan text and check-ins stay in the browser's local storage.

## How we built it

BreatheEasy is plain HTML, CSS, and JavaScript with no framework, no build step, and no runtime dependencies. It loads no third-party scripts.

- **Forecasts.** The Open-Meteo Air Quality and Weather APIs need no key and allow calls straight from the browser. I saved their answers for Denver on 2026-10-10 and use those saved responses as test fixtures.
- **AQI math.** The daily AQI follows 40 CFR Part 58, Appendix G, including the 2024 PM2.5 breakpoints, the 17-period 8-hour ozone rule, and EPA's truncation rules. Unit tests use EPA's own worked examples from its AQI Technical Assistance Document.
- **Model.** `js/model.js` is a hand-written L2-regularised logistic regression trained by gradient descent on the device.
- **Signed exports.** `js/sign.js` computes SHA-256 in plain JavaScript and is checked against the FIPS 180-4 known-answer vectors, including the one-million-letter vector.
- **Offline.** The app is installable. A service worker keeps the app shell available with no signal and never caches forecast data.
- **Tests.** Node's built-in test runner runs 457 unit and DOM tests, Playwright drives headless Chromium for 192 end-to-end checks, and axe-core checks accessibility.

## Challenges

**No pollen forecast for the United States.** Open-Meteo's pollen data covers Europe only, and the project found no free source for the United States that needs no key and allows browser calls. The app says so plainly. It lets the user log a local health department's daily count at check-in and labels that figure as today's logged count, so it is never mistaken for a forecast.

**Ozone at the edges.** EPA publishes no 8-hour ozone breakpoint above 0.200 ppm, so a plain lookup caps the AQI at 300 on an extreme day. The app now computes the 1-hour and the 8-hour ozone indexes and uses the higher one. A day with a valid zero PM2.5 value and missing ozone needed its own handling, so that missing ozone is not treated as the dominant pollutant. The 8-hour average also rejects an hourly series with a gap instead of averaging hours that are not consecutive.

**When the forecast service does not answer.** Open-Meteo enforces a daily rate limit. The app keeps the last good forecast for each place and reuses it for 30 minutes. After a failed request it shows that forecast for up to 3 hours with an "as of N min ago" label, and past 3 hours it says there is no air-quality data instead of showing a stale number. Every request also gives up after 8 seconds, so a slow network cannot hang the app.

**Earning trust in a small model.** A model trained on one person's log can be wrong in ways that are hard to see, so I added three guards. It refuses to predict until it has 14 days with some good and some rough days. It breaks every prediction into per-feature contributions that add up exactly to the model's log-odds. Its calibration is measured on 12 synthetic people whose hidden pattern is known, scoring only the 100 days per person that come after the training window.

**A plan that leaves the device.** A signed export can be pasted back into the app for an integrity check, so the pasted text cannot be trusted. The serializer now refuses deeply nested or cyclic data instead of crashing, the CSV export escapes characters that a spreadsheet would treat as a formula, and user text in the Markdown export is kept inert.

## Accomplishments

**Every model and AQI figure in this text is recomputed by a test.** `tests/devpost-claims.test.js` recalculates them from the shipped code, so a later change cannot quietly make the page false.

**The app checks itself on the device.** The Verification tab recomputes 76 checks with the same engine the test suite runs. On 1,200 held-out days from 12 synthetic people, the model is right 75.1% of the time against 51.7% for always guessing the most common answer. Its Brier score is 0.172, against 0.252 for that baseline and 0.157 for the best possible score.

**The method matches the published numbers.** On the real Denver forecast saved on 2026-10-10, the app's EPA-method AQI for the following day is 140. Open-Meteo's own peak hourly U.S. AQI for that day is 143. The app shows both. On the labelled synthetic demo, the model ranks pollen and ozone as the top two links and is right on 84% of 19 held-out days, against 68% for the baseline.

**Clear limits.** Demo and calibration data are synthetic and are tagged SYNTHETIC wherever they appear. The app never generates medication names, doses, or treatment steps. It is not a medical device, and it has not been validated on patients.

## What we learned

- A number the app cannot stand behind is worse than no number. Dropping a saved forecast after 3 hours and saying there is no data is more honest than showing a stale AQI.
- A small model needs guards more than it needs size. Waiting for enough days, showing each feature's contribution, and measuring calibration on data with a known answer do more for trust than a larger model would.
- The hard bugs were at the edges. A gap in an hourly series, a zero reading beside a missing one, and a saved copy edited by hand each needed their own test.

## What's next

- A pollen forecast for the United States, if a free source that needs no key and allows browser calls becomes available.
- A recorded walkthrough of the Workbench, Verification, and What-if tabs.
- Multi-profile support for families managing asthma for more than one child.

## Built with

JavaScript (plain, no framework), HTML, CSS, the Open-Meteo Air Quality, Weather, and Geocoding APIs, the Node.js built-in test runner, and Playwright and axe-core for tests only. None of the test tools ship to users.

AI coding tools wrote most of the code and tests under solo human direction.

## Try it out

- Live app at https://aariv.xyz/Breatheasy/ (add `?demo=1` to the address for the labelled synthetic demo)
- Source code at https://github.com/draarivpatel-ui/Breatheasy

## Where each number comes from

Verified Dec 3, 2026 unless a source is named.

| Number | Source |
|---|---|
| 457 unit and DOM tests passed | `npm test` on Node v26.8.1 |
| 192 headless-Chromium checks passed | `python3 tests/e2e.py` |
| 76 benchmark checks passed | `node -e "console.log(require('./js/benchmark.js').run().passed)"` |
| 50 self-tests passed | `node -e "console.log(require('./js/selftest.js').run().passed)"` |
| 1,200 held-out days, 12 synthetic people, 100 later days each | `js/benchmark.js` and `tests/devpost-claims.test.js` |
| 75.1% against 51.7%, Brier 0.172 against 0.252 and 0.157 | `js/benchmark.js`, printed with the same one-decimal rounding the Verification tab uses |
| AQI 140 against Open-Meteo's 143 | `tests/devpost-claims.test.js` |
| 84% of 19 held-out days against 68% | `tests/devpost-claims.test.js` |
| 14 logged days before the model predicts | `tests/devpost-claims.test.js` |
| Zone cut-offs of 80% and 50% | `tests/devpost-claims.test.js` |
| Denver metro among worst for ozone, dozens of unhealthy days per year, 2022 to 2024 | American Lung Association, *State of the Air 2026*, Colorado press release, linked in the README |
