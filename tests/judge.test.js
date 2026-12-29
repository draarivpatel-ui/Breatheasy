const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DEMO = require('../js/demo.js');
const MODEL = require('../js/model.js');
const JUDGE = require('../js/judge.js');

test('30s judge demo script is timed and computed by the real synthetic model', () => {
  const script = JUDGE.buildJudgeScript();
  const entries = DEMO.generate(JUDGE.END_DATE, 75, 400, 42);
  const trained = MODEL.train(entries);
  const rows = MODEL.rows(entries);
  const latest = MODEL.predict(trained.model, rows[rows.length - 1].x);

  assert.equal(script.totalMs, 30000);
  assert.equal(script.phaseMs, 10000);
  assert.equal(script.phases.length, 3);
  assert.equal(script.entries.length, entries.length);
  assert.equal(script.trained.days, trained.days);
  assert.equal(script.evaluation.accuracy, trained.evaluation.accuracy);
  assert.equal(script.evaluation.baseline, trained.evaluation.baseline);
  assert.equal(script.latest.p, latest.p);
  assert.equal(script.strongest.weight, trained.weights[0].weight);
  assert.ok(script.accuracyPointLift >= 0, 'synthetic model should not lose to its baseline in this fixture');
  assert.equal(JSON.stringify(JUDGE.buildJudgeScript()), JSON.stringify(script));
});

test('30s judge demo markup places an explicit button and live proof card before the air outlook', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const judge = fs.readFileSync(path.join(root, 'js/judge.js'), 'utf8');
  const button = html.match(/<button[^>]*id="judge-run"[^>]*>[\s\S]*?<\/button>/)?.[0];
  assert.ok(button, 'judge demo button is missing');
  assert.match(button, /type="button"/);
  assert.match(button, /aria-controls="judge-proof"/);
  assert.match(button, /Run 30s Judge Demo/);
  assert.match(html, /<div class="judge-proof-card" id="judge-proof" aria-live="polite">/);
  assert.ok(html.indexOf('id="judge-run"') < html.indexOf('<section id="today"'), 'demo must be above the air outlook');
  assert.match(html, /<script src="js\/judge\.js\?v=be-[a-f0-9]{10}"><\/script>/);
  assert.match(app, /\$\('#judge-run'\)\.addEventListener\('click', startJudge\)/);
  assert.match(app, /J\.buildJudgeScript\(\)/);
  assert.doesNotMatch(judge, /innerHTML/);
});
