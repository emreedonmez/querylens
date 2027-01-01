import { appendFile, readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

export function evaluateReport(report, percent = 25, minMs = 0.5) {
  if (!Number.isFinite(percent) || percent < 0 || !Number.isFinite(minMs) || minMs < 0)
    throw new Error('Thresholds must be finite non-negative numbers.');
  const workload = report?.format === 'querylens/workload-v1';
  const cases = workload ? report.cases?.map((c) => (c.error ? null : c.report)) : [report];
  if (report?.equivalent !== true || !cases?.length || (workload && !report.summary))
    throw new Error('No verified comparison available.');
  const rows = cases.map((c, i) => {
    const a = c?.baseline?.stats?.median,
      b = c?.candidate?.stats?.median;
    if (
      c?.equivalent !== true ||
      !['querylens/v2', 'querylens/v1'].includes(c?.format) ||
      ![a, b].every((n) => Number.isFinite(n) && n >= 0)
    )
      throw new Error('Missing or invalid verified case.');
    const delta = b - a;
    const flagged = a > 0 && delta > minMs && delta > (a * percent) / 100;
    return { case: i + 1, a, b, flagged, change: a === 0 ? null : (100 * delta) / a };
  });
  // Only numeric data is included. Reports can also contain private SQL and result rows.
  const summary = [
    '## QueryLens · SQLite performance',
    '',
    'Cases are in scenario order. Candidate vs baseline in the same run. Review increases above both ' +
      percent +
      '% and ' +
      minMs +
      ' ms.',
    '',
    '| Case | Baseline (ms) | Candidate (ms) | Change | Result |',
    '|---|---:|---:|---:|---|',
    ...rows.map(
      (r) =>
        '| ' +
        r.case +
        ' | ' +
        r.a.toFixed(4) +
        ' | ' +
        r.b.toFixed(4) +
        ' | ' +
        (r.change === null ? '—' : r.change.toFixed(1) + '%') +
        ' | ' +
        (r.change === null ? 'Below resolution' : r.flagged ? 'Review' : 'Within budget') +
        ' |',
    ),
    '',
    'Timing varies across runners. Confirm regressions on stable hardware.',
    '',
  ].join('\n');
  return { rows, summary, flagged: rows.some((r) => r.flagged) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { positionals, values } = parseArgs({
      options: {
        percent: { type: 'string', default: '25' },
        'min-ms': { type: 'string', default: '0.5' },
        strict: { type: 'boolean', default: false },
      },
      allowPositionals: true,
    });
    if (positionals.length !== 1 || !values.percent.trim() || !values['min-ms'].trim())
      throw Error('Expected one report and numeric thresholds.');
    const data = JSON.parse(await readFile(positionals[0], 'utf8'));
    const { summary, flagged } = evaluateReport(
      data,
      Number(values.percent),
      Number(values['min-ms']),
    );
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
    if (flagged) {
      if (process.env.GITHUB_ACTIONS)
        console.log('::warning::Review the QueryLens performance summary.');
      if (values.strict) process.exitCode = 1;
    }
  } catch {
    console.error(
      'Expected a verified QueryLens JSON report and valid thresholds. Usage: npm run perf:check -- report.json [--percent 25] [--min-ms 0.5] [--strict]',
    );
    process.exitCode = 2;
  }
}
