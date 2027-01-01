import type { ComparisonReport, Report, WorkloadReport } from '../types';
import { isWorkloadReport } from '../types';
import { weightedSummary } from './workload';
import { workloadImpact, comparePlans } from './impact';
import { isReport, parseStored } from '../reporting';

export function simulate(report: WorkloadReport, frequencies: number[]) {
  if (
    !report.equivalent ||
    !report.summary ||
    frequencies.length !== report.cases.length ||
    frequencies.some((f) => !Number.isSafeInteger(f) || f < 0 || f > 1_000_000) ||
    !frequencies.some(Boolean)
  )
    return null;
  const cases = report.cases.map((c, i) => ({ ...c, frequency: frequencies[i] }));
  const summary = weightedSummary(cases);
  if (!summary) return null;
  const active = cases.filter((c) => c.frequency > 0);
  const impact = workloadImpact({ ...report, cases: active, summary });
  if (!impact) return null;
  const indistinct = active.every((c) => {
    const { baseline: a, candidate: b } = c.report!;
    return a.stats.q1 <= b.stats.q3 && b.stats.q1 <= a.stats.q3;
  });
  return {
    summary,
    payback: indistinct ? null : impact.payback,
    indistinct,
    saved: summary.baseline - summary.candidate,
  };
}

export function advice(report: Report) {
  if (!report.equivalent) return ['mismatch'] as const;
  const { baseline: a, candidate: b } = report;
  const has = (k: string) => b.plan.some((p) => p.kind === k);
  const hints: string[] = [];
  const diff = comparePlans(a.plan, b.plan);
  if (has('sort')) hints.push('sort');
  if (has('scan') && !has('covering')) hints.push('scan');
  if (!diff.changes.length && !diff.structureOnly) hints.push('same');
  if (has('covering')) hints.push('cover');
  else if (has('search')) hints.push('search');
  if (b.stats.q1 > a.stats.q3) hints.push('slower');
  else if (b.stats.q3 >= a.stats.q1) hints.push('overlap');
  if (b.bytes > a.bytes) hints.push('space');
  return hints;
}

export function readReport(raw: string) {
  const r = parseStored(raw);
  if (!isReport(r)) throw new Error('Invalid report');
  if (isWorkloadReport(r)) {
    if (
      r.cases.length > 24 ||
      !r.costs ||
      !Number.isFinite(r.costs.buildMs) ||
      r.costs.buildMs < 0 ||
      r.cases.some(
        (c) =>
          typeof c.caseId !== 'string' ||
          typeof c.queryId !== 'string' ||
          typeof c.label !== 'string' ||
          !Number.isSafeInteger(c.frequency) ||
          c.frequency < 1 ||
          c.frequency > 1_000_000,
      )
    )
      throw new Error('Invalid workload');
  }
  const cases = isWorkloadReport(r) ? r.cases.map((c) => c.report) : [r];
  for (const c of cases) {
    if (!c) continue;
    if (
      [c.baseline.stats.median, c.candidate.stats.median].some((m) => m < 0) ||
      (c.config.parameters &&
        Object.values(c.config.parameters).some(
          (v) => v !== null && typeof v !== 'string' && typeof v !== 'number',
        ))
    )
      throw new Error('Invalid measures or parameters');
  }
  return r;
}
const sorted = (obj: Record<string, unknown> = {}) =>
  JSON.stringify(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
function flatten(r: ComparisonReport) {
  if (!r.equivalent) return null;
  if (isWorkloadReport(r)) {
    if (!r.summary || r.cases.some((c) => c.error || !c.report?.equivalent)) return null;
    return r.cases.map((c) => ({
      key: JSON.stringify([c.queryId, c.caseId]),
      frequency: c.frequency,
      report: c.report!,
    }));
  }
  return [{ key: 'single', frequency: 1, report: r }];
}
export function compareReports(left: ComparisonReport, right: ComparisonReport) {
  const a = flatten(left),
    b = flatten(right);
  if (!a || !b) return { error: 'failed' } as const;
  if (!a.length || a.length !== b.length || new Set(a.map((x) => x.key)).size !== a.length)
    return { error: 'different' } as const;
  const rows: {
    key: string;
    name: string;
    first: number;
    second: number;
    changed: boolean;
    frequency: number;
  }[] = [];
  let runtimeChanged = false;
  for (const item of a) {
    const target = b.find((t) => t.key === item.key);
    if (!target || item.frequency !== target.frequency) return { error: 'different' } as const;
    const x = item.report,
      y = target.report;
    if (
      x.config.sql !== y.config.sql ||
      sorted(x.config.parameters) !== sorted(y.config.parameters) ||
      x.config.scale !== y.config.scale ||
      x.config.repetitions !== y.config.repetitions ||
      x.source?.id !== y.source?.id ||
      x.config.sourceId !== y.config.sourceId ||
      x.environment.seed !== y.environment.seed ||
      x.environment.generator !== y.environment.generator ||
      x.result.count !== y.result.count ||
      JSON.stringify(x.result.columns) !== JSON.stringify(y.result.columns)
    )
      return { error: 'different' } as const;
    runtimeChanged ||=
      x.environment.sqlite !== y.environment.sqlite ||
      x.environment.sqljs !== y.environment.sqljs ||
      x.environment.userAgent !== y.environment.userAgent;
    const plan = comparePlans(x.candidate.plan, y.candidate.plan);
    rows.push({
      key: item.key,
      name: x.config.title,
      first: x.candidate.stats.median,
      second: y.candidate.stats.median,
      changed: plan.changes.length > 0 || plan.structureOnly,
      frequency: item.frequency,
    });
  }
  const total = rows.reduce((s, r) => s + r.frequency, 0);
  const mean = (key: 'first' | 'second') =>
    rows.reduce((s, r) => s + r.frequency * r[key], 0) / total;
  return { rows, first: mean('first'), second: mean('second'), runtimeChanged };
}
