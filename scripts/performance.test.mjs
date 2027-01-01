import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateReport } from './performance.mjs';
const report = (a, b) => ({
  format: 'querylens/v2',
  config: { sql: 'private SQL' },
  equivalent: true,
  baseline: { stats: { median: a } },
  candidate: { stats: { median: b } },
});
test('time budgets require both absolute and relative increases', () => {
  assert.equal(evaluateReport(report(1, 2)).flagged, true);
  assert.equal(evaluateReport(report(0.01, 0.03)).flagged, false);
  assert.equal(evaluateReport(report(20, 21)).flagged, false);
  assert.equal(evaluateReport(report(0, 1)).rows[0].change, null);
  assert.equal(evaluateReport(report(10, 1)).flagged, false);
});
test('a per-case regression is visible even with a fast second case', () => {
  const result = evaluateReport({
    format: 'querylens/workload-v1',
    summary: {},
    equivalent: true,
    cases: [{ report: report(1, 3) }, { report: report(10, 1) }],
  });
  assert.equal(result.flagged, true);
  assert.equal(result.rows.length, 2);
  assert.doesNotMatch(result.summary, /private SQL/);
});
test('rejects mismatches, malformed reports and invalid thresholds', () => {
  assert.throws(() => evaluateReport({ ...report(1, 2), equivalent: false }));
  assert.throws(() => evaluateReport(report(NaN, 2)));
  assert.throws(() => evaluateReport(report(1, 2), -1));
});
