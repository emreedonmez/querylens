import { tr } from '../i18n';
import { useState } from 'react';
import type { WorkloadReport } from '../types';
import { Simulator } from './Lab';
import { WorkloadImpact } from './WorkloadImpact';
import { Evidence } from './Evidence';
import { downloadReport, formatBytes, formatMs } from '../reporting';

export function WorkloadEvidence({ report, stale }: { report: WorkloadReport; stale: boolean }) {
  const [selected, setSelected] = useState(0);
  const current = report.cases[selected],
    summary = report.summary;
  return (
    <section className="workload-evidence" aria-label={tr('Workload report')}>
      <div className="report-heading">
        <h2>{tr('Workload comparison')}</h2>
        <div className="export-actions">
          <button
            aria-label={tr('Export workload JSON')}
            onClick={() => downloadReport(report, 'json')}
          >
            JSON
          </button>
          <button onClick={() => downloadReport(report, 'md')}>Markdown</button>
        </div>
      </div>
      {stale && (
        <div className="notice warning" role="status">
          {tr('Settings changed. Run again to update this workload.')}{' '}
        </div>
      )}
      {summary ? (
        <p className="weighted-summary">
          {tr('Weighted mean:')}{' '}
          <strong>
            {formatMs(summary.baseline)} → {formatMs(summary.candidate)} {tr('ms / execution')}{' '}
          </strong>{' '}
          · {summary.frequency.toLocaleString(tr('en-US', 'tr-TR'))} {tr('declared executions')}{' '}
          {summary.ratio
            ? ` · ${tr('baseline / candidate', 'başlangıç / aday')} ${summary.ratio.toFixed(2)}×`
            : tr('· ratio below timer resolution')}
        </p>
      ) : (
        <div className="notice warning" role="status">
          {tr(
            'Aggregate unavailable. Resolve failed or mismatched cases before claiming an improvement.',
          )}{' '}
        </div>
      )}
      <p className="fine-print">
        {tr(
          'Weighted from case medians and declared frequencies; not an actual production replay. Index build:',
        )}{' '}
        {formatMs(report.costs.buildMs)} {tr('ms · database')}{' '}
        {formatBytes(report.costs.baselineBytes)} → {formatBytes(report.costs.candidateBytes)}.
      </p>
      <WorkloadImpact report={report} select={setSelected} />
      {!stale && <Simulator report={report} />}
      <div className="table-scroll">
        <table>
          <caption>
            {tr(
              'Each case is measured independently. Select a case for its plans, rows and samples.',
            )}{' '}
          </caption>
          <thead>
            <tr>
              <th scope="col">{tr('Query / case')}</th>
              <th scope="col">{tr('Frequency')}</th>
              <th scope="col">{tr('Baseline ms')}</th>
              <th scope="col">{tr('Candidate ms')}</th>
              <th scope="col">{tr('Result')}</th>
            </tr>
          </thead>
          <tbody>
            {report.cases.map((item, i) => (
              <tr
                key={JSON.stringify([item.queryId, item.caseId])}
                className={selected === i ? 'selected-case' : ''}
              >
                <th scope="row">
                  <button aria-pressed={selected === i} onClick={() => setSelected(i)}>
                    {item.queryName} / {item.label}
                  </button>
                </th>
                <td>{item.frequency}</td>
                <td>{item.report ? formatMs(item.report.baseline.stats.median) : '—'}</td>
                <td>{item.report ? formatMs(item.report.candidate.stats.median) : '—'}</td>
                <td>
                  {item.error
                    ? tr('Error')
                    : !item.report?.equivalent
                      ? tr('Mismatch')
                      : tr('Equal results')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {current.error ? (
        <div className="notice error" role="alert">
          {current.queryName} / {current.label}: {current.error}
        </div>
      ) : (
        current.report && <Evidence key={current.report.id} report={current.report} stale={stale} />
      )}
      <details className="report-method">
        <summary>{tr('Workload method')}</summary>
        <ul>
          {report.notes.map((note) => (
            <li key={note}>{tr(note)}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
