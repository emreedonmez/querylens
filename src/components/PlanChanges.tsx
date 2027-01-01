import { tr } from '../i18n';
import type { PlanNode } from '../types';
import { comparePlans } from '../engine/impact';

export function PlanChanges({
  baseline,
  candidate,
}: {
  baseline: PlanNode[];
  candidate: PlanNode[];
}) {
  const { changes, structureOnly } = comparePlans(baseline, candidate);
  if (!changes.length)
    return (
      <p className="plan-change-note">
        {structureOnly
          ? tr('Plan order or nesting changed. Both plans contain the same operations.')
          : tr('Both plans use the same operations in the same order.')}
      </p>
    );
  return (
    <details className="plan-changes">
      <summary>
        {tr('Plan changes ·')} {changes.reduce((sum, row) => sum + Math.abs(row.count), 0)}{' '}
        {tr('operation differences')}{' '}
      </summary>
      <ul>
        {changes.map((row) => (
          <li key={row.detail}>
            <span>
              {row.count > 0 ? tr('Added') : tr('Removed')}
              {Math.abs(row.count) > 1 && ' ×' + Math.abs(row.count)}
            </span>
            <code>{row.detail}</code>
          </li>
        ))}
      </ul>
    </details>
  );
}
