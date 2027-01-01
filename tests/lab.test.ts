import { it, expect } from 'vitest';
import { advice, compareReports, readReport, simulate } from '../src/engine/lab';
import { describePlan } from '../src/engine/postgres';
import raw from '../docs/case-study/report.json';
import type { WorkloadReport } from '../src/types';
const example = raw as unknown as WorkloadReport;
const first = example.cases[0].report!;
it('reweights measured medians without mutating the original report', () => {
  const initial = JSON.stringify(example);
  expect(simulate(example, [60, 20, 20])?.payback).toBe(18);
  expect(simulate(example, [3, 1, 4])?.payback).toBe(28);
  expect(simulate(example, [15, 5, 80])?.payback).toBe(68);
  expect(simulate(example, [0, 0, 1])?.payback).toBeNull();
  expect(JSON.stringify(example)).toBe(initial);
});
it('does not simulate invalid frequencies or hide failed cases behind zero weight', () => {
  for (const mix of [[0, 0, 0], [1, -1, 2], [NaN, 1, 2], [1], [3, 4, 1.1], [0, 1, 1000001]])
    expect(simulate(example, mix)).toBeNull();
  const r = structuredClone(example);
  r.cases[0].report!.equivalent = false;
  expect(simulate(r, [0, 1, 1])).toBeNull();
});
it('recommendations distinguish verified searches and unresolved results', () => {
  expect([...advice(first)]).toContain('search');
  expect(advice({ ...first, equivalent: false })).toEqual(['mismatch']);
  expect([...advice(example.cases[2].report!)]).toContain('same');
});
it('compares like-for-like runs by case identity, independently of case ordering', () => {
  const r = structuredClone(example);
  r.cases.reverse();
  r.cases[0].report!.environment.userAgent = 'another platform';
  const diff = compareReports(example, r);
  expect(diff.rows).toHaveLength(3);
  expect(diff.runtimeChanged).toBe(true);
  expect(diff.second).toBeCloseTo(example.summary!.candidate);
});
it('refuses incompatible data, changed SQL, failed cases and altered weights', () => {
  const r = structuredClone(example);
  r.cases[1].frequency++;
  expect(compareReports(r, example).error).toBe('different');
  expect(
    compareReports(first, { ...first, config: { ...first.config, sql: 'SELECT 1' } }).error,
  ).toBe('different');
  expect(
    compareReports(first, { ...first, environment: { ...first.environment, seed: 1 } }).error,
  ).toBe('different');
  expect(compareReports(example, { ...example, equivalent: false }).error).toBe('failed');
});
it('two candidates may have different indexes and different plans', () => {
  const r = structuredClone(first);
  r.candidate.plan = r.baseline.plan;
  r.config.indexes = '';
  expect(compareReports(first, r).rows?.[0].changed).toBe(true);
});
it('parses report downloads and rejects malformed inputs', () => {
  expect(readReport(JSON.stringify(example)).id).toBe(example.id);
  expect(() => readReport('{}')).toThrow();
  const r = structuredClone(example);
  r.cases[0].frequency = 0;
  expect(() => readReport(JSON.stringify(r))).toThrow();
});
it('reads a nested PostgreSQL plan while bounding size and depth', () => {
  const seq = { 'Node Type': 'Seq Scan', 'Relation Name': 'orders', 'Plan Rows': 10 };
  expect(describePlan([{ Plan: { 'Node Type': 'Sort', Plans: [seq] } }])).toEqual([
    'Sort',
    '  Seq Scan · orders · ≈ 10',
  ]);
  expect(() => describePlan([{ Plan: {} }])).toThrow();
  expect(() => describePlan({ Plan: { ...seq, Plans: Array(501).fill(seq) } })).toThrow();
});

function planChain(depth: number) {
  // The root is depth 0, so a chain to `depth` has depth + 1 nodes.
  let node: Record<string, unknown> = { 'Node Type': 'Seq Scan', 'Relation Name': 'orders' };
  for (let i = depth; i > 0; i--) node = { 'Node Type': 'Limit', Plans: [node] };
  return [{ Plan: node }];
}
function planWide(children: number) {
  const child = { 'Node Type': 'Seq Scan', 'Relation Name': 'orders', 'Plan Rows': 1 };
  return [
    {
      Plan: {
        'Node Type': 'Append',
        Plans: Array.from({ length: children }, () => ({ ...child })),
      },
    },
  ];
}
it('accepts a PostgreSQL plan at depth 40 and rejects depth 41', () => {
  const lines = describePlan(planChain(40));
  expect(lines).toHaveLength(41);
  expect(lines[0]).toBe('Limit');
  expect(lines[40]).toBe('  '.repeat(40) + 'Seq Scan · orders');
  expect(() => describePlan(planChain(41))).toThrow();
});
it('accepts a PostgreSQL plan with 500 nodes and rejects 501', () => {
  const lines = describePlan(planWide(499));
  expect(lines).toHaveLength(500);
  expect(lines[0]).toBe('Append');
  expect(lines[499]).toBe('  Seq Scan · orders · ≈ 1');
  expect(() => describePlan(planWide(500))).toThrow();
});
