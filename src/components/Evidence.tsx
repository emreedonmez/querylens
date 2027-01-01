import { tr } from '../i18n';
import { Advice } from './Lab';
import { PlanChanges } from './PlanChanges';
import { useState } from 'react';
import { CheckCircle2, AlertTriangle, Download } from 'lucide-react';
import type { Measurement, PlanNode, Report } from '../types';
import { downloadReport, formatBytes, formatCell, formatMs, serialize } from '../reporting';

function Plan({ nodes, title }: { nodes: PlanNode[]; title: string }) {
  const depth = (node: PlanNode) => {
    let current = node,
      value = 0;
    const visited = new Set([node.id]);
    while (value < 8) {
      const parent = nodes.find((item) => item.id === current.parent);
      if (!parent || visited.has(parent.id)) break;
      visited.add(parent.id);
      current = parent;
      value++;
    }
    return value;
  };
  return (
    <section className="plan-panel" aria-label={`${tr(title)} ${tr('query plan')}`}>
      <h3>
        <i className={`series-dot ${title === 'Baseline' ? 'a' : 'b'}`} />
        {tr(title)}
      </h3>
      <ol className="plan-tree">
        {nodes.map((node) => (
          <li key={node.id} style={{ marginLeft: depth(node) * 16 }}>
            <code>{node.detail}</code>
            <details>
              <summary>{tr('Details')}</summary>
              <p>{tr(node.explanation)}</p>
              <span className="fine-print">
                {tr('Node')} {node.id} {tr('· parent')} {node.parent}
              </span>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
function Distribution({ a, b }: { a: Measurement; b: Measurement }) {
  const maximum = Math.max(a.stats.max, b.stats.max, 0.001) * 1.1;
  const x = (value: number) => 90 + (value / maximum) * 460;
  return (
    <figure className="distribution">
      <figcaption>
        {tr('Read samples')} <span>{tr('ms / query')}</span>
      </figcaption>
      <div className="chart-scroll" tabIndex={0} role="region" aria-label={tr('Read timing chart')}>
        <svg
          viewBox="0 0 590 140"
          role="img"
          aria-label={`Baseline median ${formatMs(a.stats.median)} ms; candidate median ${formatMs(b.stats.median)} ms. Dots represent measured samples.`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line
                x1={x(maximum * t)}
                x2={x(maximum * t)}
                y1="10"
                y2="107"
                className="grid-line"
              />
              <text x={x(maximum * t)} y="130" textAnchor="middle" className="axis-label">
                {t === 0 ? '0' : formatMs(maximum * t)}
              </text>
            </g>
          ))}
          {[a, b].map((m, i) => {
            const y = 32 + i * 52;
            return (
              <g key={i} className={i ? 'series-b' : 'series-a'}>
                <text x="0" y={y + 4} className="series-label">
                  {i ? tr('Candidate') : tr('Baseline')}
                </text>
                <line x1={x(m.stats.min)} x2={x(m.stats.max)} y1={y} y2={y} className="whisker" />
                <rect
                  x={x(m.stats.q1)}
                  y={y - 10}
                  width={Math.max(2, x(m.stats.q3) - x(m.stats.q1))}
                  height="20"
                  className="quartile"
                />
                <line
                  x1={x(m.stats.median)}
                  x2={x(m.stats.median)}
                  y1={y - 13}
                  y2={y + 13}
                  className="median-line"
                />
                {m.samples.map((sample, j) => (
                  <circle key={j} cx={x(sample)} cy={y + ((j % 3) - 1) * 4} r="2.5">
                    <title>{formatMs(sample)} ms</title>
                  </circle>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}

export function Evidence({ report, stale }: { report: Report; stale: boolean }) {
  const [tab, setTab] = useState<'plans' | 'rows' | 'measurements'>('plans');
  const a = report.baseline,
    b = report.candidate;
  const ratio = a.stats.median > 0 && b.stats.median > 0 ? a.stats.median / b.stats.median : null;
  const overlap = a.stats.q1 <= b.stats.q3 && b.stats.q1 <= a.stats.q3;
  return (
    <section className="evidence" aria-label={tr('Comparison report')}>
      <div className="report-heading">
        <div>
          <h2>{tr('Comparison')}</h2>
          <span>
            {report.source
              ? report.source.name
              : `${report.config.scale.toLocaleString(tr('en-US', 'tr-TR'))} ${tr('orders')}`}{' '}
            · {report.config.repetitions} {tr('paired samples')}{' '}
          </span>
        </div>
        <div className="export-actions">
          <button
            aria-label={tr('Export JSON report')}
            onClick={() => downloadReport(report, 'json')}
          >
            <Download size={13} />
            JSON
          </button>
          <button onClick={() => downloadReport(report, 'md')}>Markdown</button>
        </div>
      </div>
      {stale && (
        <div className="notice warning" role="status">
          {tr('Settings changed. Run again to update this report.')}{' '}
        </div>
      )}
      {report.format === 'querylens/v1' && (
        <div className="notice warning">
          {tr('Legacy report: rerun for lossless INTEGER verification.')}{' '}
        </div>
      )}
      <div className={`verification ${report.equivalent ? 'verified' : 'mismatch'}`}>
        {report.equivalent ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
        <strong>
          {report.equivalent
            ? tr('Results verified')
            : tr('Results differ — comparison is not equivalent')}
        </strong>
        <span>
          {report.result.count.toLocaleString(tr('en-US', 'tr-TR'))} {tr('rows · order ignored')}
        </span>
      </div>
      {!stale && <Advice report={report} />}
      <div className="result-nav" aria-label={tr('Report sections')}>
        {(['plans', 'rows', 'measurements'] as const).map((value) => (
          <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>
            {value === 'plans'
              ? tr('Query plans')
              : value === 'rows'
                ? tr('Results')
                : tr('Measurements')}
          </button>
        ))}
      </div>
      {tab === 'plans' && (
        <>
          <PlanChanges baseline={a.plan} candidate={b.plan} />
          <div className="plan-comparison">
            <Plan nodes={a.plan} title="Baseline" />
            <Plan nodes={b.plan} title="Candidate" />
          </div>
        </>
      )}
      {tab === 'rows' && (
        <div className="rows-panel">
          <div className="table-scroll">
            <table>
              <caption>
                {tr('First')} {report.result.rows.length} {tr('of')}{' '}
                {report.result.count.toLocaleString(tr('en-US', 'tr-TR'))}{' '}
                {tr('rows; verification used the complete result.')}{' '}
              </caption>
              <thead>
                <tr>
                  {report.result.columns.map((column, i) => (
                    <th scope="col" key={i}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.result.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j} title={formatCell(cell)}>
                        {formatCell(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.result.count === 0 && <p className="fine-print">{tr('No rows returned.')}</p>}
        </div>
      )}
      {tab === 'measurements' && (
        <div className="measurement-panel">
          <div className="table-scroll">
            <table>
              <caption className="sr-only">{tr('Read measurements and index costs')}</caption>
              <thead>
                <tr>
                  <th scope="col">{tr('Metric')}</th>
                  <th scope="col">{tr('Baseline')}</th>
                  <th scope="col">{tr('Candidate')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{tr('Median read')}</th>
                  <td>{formatMs(a.stats.median)} ms</td>
                  <td>{formatMs(b.stats.median)} ms</td>
                </tr>
                <tr>
                  <th scope="row">{tr('p95 sample')}</th>
                  <td>{formatMs(a.stats.p95)} ms</td>
                  <td>{formatMs(b.stats.p95)} ms</td>
                </tr>
                <tr>
                  <th scope="row">{tr('Middle 50%')}</th>
                  <td>
                    {formatMs(a.stats.q1)}–{formatMs(a.stats.q3)} ms
                  </td>
                  <td>
                    {formatMs(b.stats.q1)}–{formatMs(b.stats.q3)} ms
                  </td>
                </tr>
                <tr>
                  <th scope="row">{tr('Database size')}</th>
                  <td>{formatBytes(a.bytes)}</td>
                  <td>{formatBytes(b.bytes)}</td>
                </tr>
                <tr>
                  <th scope="row">{tr('Index build')}</th>
                  <td>—</td>
                  <td>{formatMs(b.buildMs)} ms</td>
                </tr>
                <tr>
                  <th scope="row">{tr('Insert batch · 200 rows')}</th>
                  <td>
                    {report.writes
                      ? `${formatMs(report.writes.baseline.stats.median)} ms`
                      : tr('Not measured')}
                  </td>
                  <td>
                    {report.writes
                      ? `${formatMs(report.writes.candidate.stats.median)} ms`
                      : tr('Not measured')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="comparison-note">
            {!report.equivalent
              ? tr('Results differ. These timings do not establish an improvement.')
              : ratio === null
                ? tr('Read ratio is below timer resolution.')
                : ratio === 1
                  ? tr('Same measured median.')
                  : ratio > 1
                    ? tr(
                        `Candidate reads ${ratio.toFixed(2)}× faster in this run.`,
                        `Aday bu ölçümde ${ratio.toFixed(2)} kat hızlı okundu.`,
                      )
                    : tr(
                        `Candidate reads ${(1 / ratio).toFixed(2)}× slower in this run.`,
                        `Aday bu ölçümde ${(1 / ratio).toFixed(2)} kat yavaş okundu.`,
                      )}
            {overlap && ' Middle-50% ranges overlap; repeat to assess noise.'}
          </p>
          <Distribution a={a} b={b} />
          <details className="raw-samples">
            <summary>{tr('Raw samples')}</summary>
            <div className="table-scroll">
              <table>
                <caption>{tr('Normalized read samples · ms / query')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{tr('Pair')}</th>
                    <th scope="col">{tr('Baseline')}</th>
                    <th scope="col">{tr('Candidate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {a.samples.map((sample, i) => (
                    <tr key={i}>
                      <th scope="row">
                        {i + 1} · {i % 2 ? 'BA' : 'AB'}
                      </th>
                      <td>{sample.toFixed(6)}</td>
                      <td>{b.samples[i].toFixed(6)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
      <details className="report-method">
        <summary>{tr('Method & source')}</summary>
        <dl>
          <dt>SQL</dt>
          <dd>
            <code>{report.config.sql}</code>
          </dd>
          <dt>{tr('Parameters')}</dt>
          <dd>
            <pre>{serialize(report.config.parameters ?? {})}</pre>
          </dd>
          <dt>SQLite</dt>
          <dd>
            {report.environment.sqlite} / sql.js {report.environment.sqljs}
          </dd>
          <dt>{tr('Source')}</dt>
          <dd>
            {report.source
              ? `${report.source.name} (${report.source.kind})`
              : `${report.environment.generator}, seed ${report.environment.seed}`}
          </dd>
          {report.source && (
            <>
              <dt>SHA-256</dt>
              <dd>
                <code>{report.source.id}</code>
              </dd>
            </>
          )}
          <dt>{tr('Recorded')}</dt>
          <dd>{new Date(report.createdAt).toLocaleString()}</dd>
        </dl>
        <ul>
          {report.notes.map((note) => (
            <li key={note}>{tr(note)}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
