import { tr } from '../i18n';
import type { WorkloadReport } from '../types';
import { workloadImpact } from '../engine/impact';
import { formatMs } from '../reporting';

export function WorkloadImpact({
  report,
  select,
}: {
  report: WorkloadReport;
  select: (index: number) => void;
}) {
  const impact = workloadImpact(report);
  if (!impact) return null;
  return (
    <details className="workload-impact">
      <summary>
        {tr('Index impact ·')} {formatMs(Math.abs(impact.savedMs))} ms{' '}
        {impact.savedMs < 0 ? tr('added') : tr('saved')} {tr('per workload mix')}{' '}
      </summary>
      <p>
        {tr(
          'Each contribution is the difference in median read time multiplied by the case frequency. Select a case to inspect its plan.',
        )}{' '}
      </p>
      <ul>
        {impact.cases.map((row) => (
          <li key={row.index}>
            <button onClick={() => select(row.index)}>{row.name}</button>
            <span>
              {formatMs(Math.abs(row.savedMs))} ms {row.savedMs < 0 ? tr('added') : tr('saved')}
            </span>
          </li>
        ))}
      </ul>
      {impact.payback !== null && (
        <p>
          {tr('Estimated build cost recovery:')}{' '}
          <strong>
            {impact.payback.toLocaleString('en-US')} {tr('reads')}
          </strong>{' '}
          {tr(
            'at this mix. Estimate covers warm reads and the measured index build. Write maintenance and ANALYZE are excluded.',
          )}{' '}
        </p>
      )}
    </details>
  );
}
