import { tr } from '../i18n';
import { formatMs } from '../reporting';
import { isWorkloadReport } from '../types';
import type { ComparisonReport } from '../types';

export function Method() {
  return (
    <section className="reference-page">
      <h1>{tr('Measurement method')}</h1>
      <div className="prose">
        <h2>{tr('Two copies, one query')}</h2>
        <p>
          {tr(
            'The baseline preserves the source’s existing indexes. Candidate definitions are added only to the second copy. ANALYZE refreshes statistics on both; automatic indexes are disabled on both. Your original file is never changed.',
          )}{' '}
        </p>
        <h2>{tr('Verify before timing')}</h2>
        <p>
          {tr(
            'Column names and complete row multisets are compared, preserving duplicates and ignoring order. The preview retains 50 rows. Use a stable ORDER BY with LIMIT. SQLite INTEGER values are read with BigInt support: unsafe-size integers stay exact in the preview, comparison and tagged JSON exports. REAL values retain floating-point semantics.',
          )}{' '}
        </p>
        <h2>{tr('Warm, alternating samples')}</h2>
        <p>
          {tr(
            'Two warm-ups precede calibration. Each sample batches up to 128 queries to target 5 ms. Pairs alternate AB / BA. The clock includes preparation, full stepping and finalization; it excludes extracting values, verification, generation, index creation and worker messaging.',
          )}{' '}
        </p>
        <p>
          {tr(
            'Median, quartiles and p95 describe normalized batch samples, not individual-query tail latency or confidence intervals. Browser timer precision, load and background throttling affect results.',
          )}{' '}
        </p>
        <h2>{tr('Index costs')}</h2>
        <p>
          {tr(
            'Workloads use one pair of database copies and one index build for every case. Their weighted mean is sum(case median × declared frequency) / sum(frequencies). It estimates isolated warm reads, not a timed concurrent replay. A failed or mismatched case withholds the aggregate ratio.',
          )}{' '}
        </p>
        <p>
          {tr(
            'Build time excludes ANALYZE. Storage is allocated page_count × page_size. The commerce example measures five paired 200-row insert transactions with rollback and adaptive batching. Write probes are not run on uploaded data: arbitrary schemas may have constraints and triggers.',
          )}{' '}
        </p>
        <h2>{tr('File handling')}</h2>
        <p>
          {tr(
            'SQLite files up to 25 MiB and UTF-8 CSV/TSV up to 10 MiB are supported. CSV imports allow 100,000 records, 128 columns and 2 million cells. Leading-zero identifiers and integers outside the safe range stay TEXT by default. Review inferred types and NULL handling before importing.',
          )}{' '}
        </p>
        <p>
          {tr(
            'Use a standalone, checkpointed SQLite file. WAL sidecars, encrypted databases, server connections and SQL dump files are not imported. Views and schema features requiring unavailable SQLite extensions may be unsupported.',
          )}{' '}
        </p>
        <h2>{tr('Privacy & limits')}</h2>
        <p>
          {tr(
            'Uploaded data, queries and reports remain in session memory. Reloading clears them. Example-only single-query drafts and reports can be saved locally. File-based reports, workloads, parameter edits and imported scenarios are session-only. Scenario files omit database bytes and results but include SQL and parameters; review them before sharing. Explicit report and database downloads can include your data.',
          )}{' '}
        </p>
        <p>
          {tr(
            'Each operation runs in a disposable worker with cancellation and a 30-second limit. Results are capped at 100,000 rows and 12 million serialized characters. These are resilience controls, not a hardened hostile-SQL sandbox.',
          )}{' '}
        </p>
        <p>
          {tr(
            'All measurements use in-memory SQLite/WASM. They do not measure disk I/O, concurrency, network latency or durable commits. Plans describe optimizer strategies, not per-node runtime.',
          )}{' '}
        </p>
        <p>
          <a href="https://www.sqlite.org/eqp.html" target="_blank" rel="noreferrer">
            {tr('SQLite EXPLAIN QUERY PLAN documentation')}{' '}
          </a>
        </p>
      </div>
    </section>
  );
}
export function RunHistory({
  reports,
  open,
  clear,
}: {
  reports: ComparisonReport[];
  open: (report: ComparisonReport) => void;
  clear: () => void;
}) {
  return (
    <section className="reference-page">
      <div className="section-heading">
        <h1>{tr('History')}</h1>
        {reports.length > 0 && <button onClick={clear}>{tr('Clear history')}</button>}
      </div>
      <p className="fine-print">
        {tr('Last five comparisons. File-based reports last for this session only.')}{' '}
      </p>
      {reports.length ? (
        <div className="history-list">
          {reports.map((report) => (
            <button key={report.id} onClick={() => open(report)}>
              <span>
                <strong>{report.source?.name ?? report.config.title}</strong>
                <small>
                  {new Date(report.createdAt).toLocaleString()} ·{' '}
                  {report.source || report.config.sessionOnly
                    ? tr('Session only')
                    : `${report.config.scale.toLocaleString(tr('en-US', 'tr-TR'))} ${tr('orders')}`}
                </small>
              </span>
              <span>
                {isWorkloadReport(report)
                  ? report.summary
                    ? `${formatMs(report.summary.baseline)} → ${formatMs(report.summary.candidate)}`
                    : tr('Aggregate unavailable')
                  : `${formatMs(report.baseline.stats.median)} → ${formatMs(report.candidate.stats.median)}`}{' '}
                ms
              </span>
              <span>{report.equivalent ? tr('Verified') : tr('Mismatch')}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="results-empty">
          <h2>{tr('No comparisons yet')}</h2>
        </div>
      )}
    </section>
  );
}
