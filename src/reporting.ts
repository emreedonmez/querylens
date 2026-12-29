import type { Cell, ComparisonReport, Measurement, PlanNode, RunConfig } from './types';
import { isWorkloadReport } from './types';
import { workloadImpact } from './engine/impact';
import { encodeJson, decodeJson } from './codec';

export const formatMs = (value: number): string =>
  value === 0 ? '0' : value < 0.001 ? '<0.001' : value < 1 ? value.toFixed(3) : value.toFixed(2);
export const formatBytes = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1048576).toFixed(2)} MB`;
export const formatCell = (cell: Cell): string =>
  cell === null
    ? 'NULL'
    : cell instanceof Uint8Array
      ? `BLOB (${cell.length} bytes)`
      : String(cell);
export const sameConfig = (a: RunConfig, b: RunConfig): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

export const serialize = (value: unknown): string => encodeJson(value, true);
export const parseStored = decodeJson;

function inlineText(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[!-/:-@[-\x60{-~]/g, (char) => `&#${char.charCodeAt(0)};`);
}

function fenced(text: string, language: string): string {
  let width = 4;
  for (const match of text.matchAll(/~+/g)) width = Math.max(width, match[0].length + 1);
  const fence = '~'.repeat(width);
  return `${fence}${language}\n${text}\n${fence}`;
}

export function markdown(report: ComparisonReport): string {
  if (isWorkloadReport(report)) {
    const summary = report.summary;
    const impact = workloadImpact(report);
    const impactText = impact
      ? [
          '## Index impact',
          '',
          ...impact.cases.map(
            (row) =>
              `- ${inlineText(row.name)} — ${Math.abs(row.savedMs).toFixed(3)} ms ${row.savedMs < 0 ? 'added' : 'saved'} per declared mix`,
          ),
          ...(impact.payback === null
            ? []
            : [
                `Estimated build cost recovery: ${impact.payback} warm reads at this mix, excluding writes and ANALYZE.`,
              ]),
          '',
          '',
        ].join('\n')
      : '';
    return (
      `# QueryLens workload: ${inlineText(report.config.title)}\n\nRecorded: ${report.createdAt}\n\n${summary ? `Weighted mean baseline: ${formatMs(summary.baseline)} ms. Candidate: ${formatMs(summary.candidate)} ms. Declared frequency total: ${summary.frequency}.` : 'Aggregate unavailable: a case failed or returned different results.'}\n\n${report.notes.map((note) => '- ' + note).join('\n')}\n\n` +
      impactText +
      report.cases
        .map(
          (item) =>
            `## ${inlineText(item.queryName)} / ${inlineText(item.label)}\n\nFrequency: ${item.frequency}\n\n${item.report ? markdown(item.report) : 'Error: ' + inlineText(item.error ?? '')}`,
        )
        .join('\n\n')
    );
  }
  const { baseline: a, candidate: b, config: c } = report;
  return `# QueryLens experiment: ${inlineText(c.title)}

Recorded: ${report.createdAt}  
Result equivalence: **${report.equivalent ? 'equal row multisets' : 'MISMATCH — no valid speedup claim'}**  
SQLite ${report.environment.sqlite} / sql.js ${report.environment.sqljs}  
${report.source ? `Source: ${inlineText(report.source.name)} (${report.source.kind}, ${report.source.bytes} bytes)  \nSHA-256: ${report.source.id}` : `Orders: ${c.scale.toLocaleString('en-US')} · seed ${report.environment.seed} · generator ${report.environment.generator}`}

## SQL

${fenced(c.sql, 'sql')}

## Candidate indexes

${fenced(c.indexes || '-- No added indexes', 'sql')}

## Bound parameters

${fenced(serialize(c.parameters ?? {}), 'json')}

## Measurements

| Metric | Baseline | Candidate |
| --- | ---: | ---: |
| Median read (ms/query) | ${formatMs(a.stats.median)} | ${formatMs(b.stats.median)} |
| p95 read (ms/query) | ${formatMs(a.stats.p95)} | ${formatMs(b.stats.p95)} |
| Q1–Q3 (ms/query) | ${formatMs(a.stats.q1)}–${formatMs(a.stats.q3)} | ${formatMs(b.stats.q1)}–${formatMs(b.stats.q3)} |
| Queries per sample | ${a.batch} | ${b.batch} |
| Database bytes | ${a.bytes} | ${b.bytes} |
| Median 200-row insert batch (ms) | ${report.writes?.baseline.stats.median ?? 'Not measured'} | ${report.writes?.candidate.stats.median ?? 'Not measured'} |

Candidate index build: ${b.buildMs} ms (ANALYZE excluded).  
Rows returned: ${report.result.count}. Read samples per variant: ${c.repetitions}.

## Query plans

Baseline:
${fenced(a.plan.map((n) => `${n.id} [parent ${n.parent}] ${n.detail}`).join('\n'), 'text')}

Candidate:
${fenced(b.plan.map((n) => `${n.id} [parent ${n.parent}] ${n.detail}`).join('\n'), 'text')}

## Raw read samples (ms/query)

Baseline: ${a.samples.join(', ')}

Candidate: ${b.samples.join(', ')}

## Method and limits

${report.notes.map((note) => `- ${note}`).join('\n')}

Runtime: ${inlineText(report.environment.userAgent)}

The JSON report contains the complete measurement record and the first 50 result rows. Measurements are machine-specific, not universal performance claims.
`;
}

export function downloadReport(report: ComparisonReport, kind: 'json' | 'md'): void {
  const blob = new Blob([kind === 'json' ? serialize(report) : markdown(report)], {
    type: kind === 'json' ? 'application/json' : 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `querylens-${report.config.experiment}-${report.id.slice(0, 8)}.${kind}`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function isReport(value: unknown): value is ComparisonReport {
  if (!value || typeof value !== 'object') return false;
  const report = value as ComparisonReport;
  const config = report.config;
  if (
    !config ||
    typeof config.title !== 'string' ||
    typeof config.indexes !== 'string' ||
    typeof config.experiment !== 'string' ||
    ![10000, 50000, 100000].includes(config.scale) ||
    ![7, 15, 25].includes(config.repetitions) ||
    typeof report.createdAt !== 'string' ||
    typeof report.equivalent !== 'boolean' ||
    !Array.isArray(report.notes) ||
    !report.notes.every((note) => typeof note === 'string')
  )
    return false;
  if (report.format === 'querylens/workload-v1')
    return (
      typeof report.id === 'string' &&
      typeof report.config?.sql === 'string' &&
      Array.isArray(report.cases) &&
      report.cases.length > 0 &&
      report.cases.every(
        (item) =>
          item &&
          typeof item.queryName === 'string' &&
          (typeof item.error === 'string' ||
            (item.report && !isWorkloadReport(item.report) && isReport(item.report))),
      ) &&
      report.summary !== undefined &&
      Array.isArray(report.notes)
    );
  return (
    (report.format === 'querylens/v1' || report.format === 'querylens/v2') &&
    typeof report.id === 'string' &&
    typeof report.config?.sql === 'string' &&
    validVariant(report.baseline) &&
    validVariant(report.candidate) &&
    report.baseline.samples.length === report.candidate.samples.length &&
    Number.isFinite(report.candidate.buildMs) &&
    typeof report.environment?.sqlite === 'string' &&
    typeof report.environment.userAgent === 'string' &&
    typeof report.environment.sqljs === 'string' &&
    typeof report.environment.generator === 'string' &&
    (report.environment.seed === null || typeof report.environment.seed === 'number') &&
    Number.isSafeInteger(report.result?.count) &&
    Array.isArray(report.result.columns) &&
    report.result.columns.every((column) => typeof column === 'string') &&
    Array.isArray(report.result?.rows) &&
    report.result.rows.every(
      (row) =>
        Array.isArray(row) &&
        row.every(
          (cell) =>
            cell === null ||
            typeof cell === 'string' ||
            typeof cell === 'number' ||
            typeof cell === 'bigint' ||
            cell instanceof Uint8Array,
        ),
    ) &&
    (report.writes === null ||
      (validMeasurement(report.writes?.baseline) && validMeasurement(report.writes?.candidate)))
  );
}

function validMeasurement(value?: Measurement): boolean {
  return Boolean(
    value &&
    Array.isArray(value.samples) &&
    value.samples.length &&
    value.samples.every(Number.isFinite) &&
    Number.isFinite(value.batch) &&
    value.stats &&
    [
      value.stats.min,
      value.stats.max,
      value.stats.median,
      value.stats.p95,
      value.stats.q1,
      value.stats.q3,
    ].every(Number.isFinite),
  );
}
function validVariant(value?: Measurement & { bytes: number; plan: PlanNode[] }): boolean {
  return Boolean(
    validMeasurement(value) &&
    value &&
    Number.isFinite(value.bytes) &&
    Array.isArray(value.plan) &&
    value.plan.every(
      (node) =>
        node &&
        Number.isInteger(node.id) &&
        Number.isInteger(node.parent) &&
        typeof node.detail === 'string' &&
        typeof node.explanation === 'string',
    ),
  );
}
