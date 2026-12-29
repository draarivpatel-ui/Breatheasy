/* BreatheEasy: deterministic 30 second judge proof built from the synthetic demo log
 * and the real on-device logistic regression engine. The input rows are synthetic by
 * design; every reported metric is computed here, never typed in as a result. */
(function (root) {
  'use strict';
  var DEMO = root.BE_Demo;
  var MODEL = root.BE_Model;
  if ((!DEMO || !MODEL) && typeof require === 'function') {
    DEMO = DEMO || require('./demo.js');
    MODEL = MODEL || require('./model.js');
  }

  var TOTAL_MS = 30000;
  var PHASE_MS = 10000;
  var END_DATE = '2026-11-30';
  var DAYS = 75;
  var PERSONAL_BEST = 400;
  var SEED = 42;

  function percent(value) { return value * 100; }

  function buildJudgeScript() {
    var entries = DEMO.generate(END_DATE, DAYS, PERSONAL_BEST, SEED);
    var trained = MODEL.train(entries);
    if (trained.status !== 'ready') throw new Error('Judge demo model did not reach readiness');
    var rows = MODEL.rows(entries);
    var latestRow = rows[rows.length - 1];
    var latest = MODEL.predict(trained.model, latestRow.x);
    var strongest = trained.weights[0];
    var contribution = latest.contributions.filter(function (item) { return item.key === strongest.key; })[0];
    var shortTrained = MODEL.train(entries.slice(0, 30));
    var evaluation = trained.evaluation;
    var shortEvaluation = shortTrained && shortTrained.evaluation;
    var accuracyPointLift = percent(evaluation.accuracy - evaluation.baseline);
    var trainingDayLift = shortEvaluation ? percent(evaluation.accuracy - shortEvaluation.accuracy) : null;

    return {
      totalMs: TOTAL_MS,
      phaseMs: PHASE_MS,
      endDate: END_DATE,
      entries: entries,
      trained: trained,
      evaluation: evaluation,
      shortEvaluation: shortEvaluation,
      latestRow: latestRow,
      latest: latest,
      strongest: strongest,
      contribution: contribution,
      accuracyPointLift: accuracyPointLift,
      trainingDayLift: trainingDayLift,
      phases: [
        {
          key: 'data',
          metrics: [
            { key: 'days', value: trained.days, format: 'int' },
            { key: 'rough', value: trained.rough, format: 'int' },
            { key: 'good', value: trained.good, format: 'int' }
          ]
        },
        {
          key: 'score',
          metrics: [
            { key: 'accuracy', value: percent(evaluation.accuracy), format: 'percent0' },
            { key: 'baseline', value: percent(evaluation.baseline), format: 'percent0' },
            { key: 'heldout', value: evaluation.testDays, format: 'int' }
          ]
        },
        {
          key: 'explain',
          metrics: [
            { key: 'risk', value: percent(latest.p), format: 'percent0' },
            { key: 'weight', value: strongest.weight, format: 'signed2' },
            { key: 'value', value: contribution.value, format: 'plain1' }
          ]
        }
      ],
      restingMetrics: [
        { key: 'days', value: trained.days, format: 'int' },
        { key: 'accuracy', value: percent(evaluation.accuracy), format: 'percent0' },
        { key: 'baseline', value: percent(evaluation.baseline), format: 'percent0' }
      ],
      closingMetrics: [
        { key: 'lift', value: accuracyPointLift, format: 'points1' },
        { key: 'risk', value: percent(latest.p), format: 'percent0' },
        { key: 'brier', value: evaluation.brier, format: 'plain3' }
      ]
    };
  }

  var api = { TOTAL_MS: TOTAL_MS, PHASE_MS: PHASE_MS, END_DATE: END_DATE, buildJudgeScript: buildJudgeScript };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BE_Judge = api;
})(this);
