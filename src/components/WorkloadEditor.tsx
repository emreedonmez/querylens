import { tr } from '../i18n';
import { useState } from 'react';
import type { WorkloadQuery } from '../types';

export function WorkloadEditor({
  queries,
  change,
  invalid,
  disabled,
}: {
  queries: WorkloadQuery[];
  change: (value: WorkloadQuery[]) => void;
  invalid: (error: string) => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState(queries[0]?.id);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const query = queries.find((item) => item.id === selected) ?? queries[0];
  const update = (next: WorkloadQuery) =>
    change(queries.map((item) => (item.id === query.id ? next : item)));
  const caseJson = Object.hasOwn(drafts, query.id)
    ? drafts[query.id]
    : JSON.stringify(
        query.cases.map(({ label, frequency, parameters }) => ({ label, frequency, parameters })),
        null,
        2,
      );
  function editCases(value: string) {
    setDrafts((old) => ({ ...old, [query.id]: value }));
    const nextErrors = { ...errors };
    try {
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed) || !parsed.length || parsed.length > 8)
        throw new Error(tr('Use a JSON array of one to eight cases.'));
      update({ ...query, cases: parsed.map((item, i) => ({ ...item, id: `case-${i + 1}` })) });
      delete nextErrors[query.id];
    } catch (error) {
      nextErrors[query.id] = error instanceof Error ? error.message : tr('Invalid cases JSON.');
    }
    setErrors(nextErrors);
    invalid(Object.values(nextErrors)[0] ?? '');
  }
  return (
    <fieldset className="workload-editor" disabled={disabled}>
      <div className="query-selector" aria-label={tr('Workload queries')}>
        {queries.map((item) => (
          <button
            key={item.id}
            aria-pressed={item.id === query.id}
            onClick={() => setSelected(item.id)}
          >
            {item.name || 'Unnamed query'}
          </button>
        ))}
        <button
          disabled={queries.length >= 8 || disabled}
          onClick={() => {
            const id = crypto.randomUUID();
            change([
              ...queries,
              {
                id,
                name: `Query ${queries.length + 1}`,
                sql: 'SELECT 1 AS value;',
                cases: [{ id: `${id}-0`, label: 'Default', frequency: 1, parameters: {} }],
              },
            ]);
            setSelected(id);
          }}
        >
          {tr('Add query')}{' '}
        </button>
      </div>
      <div className="query-name-row">
        <label>
          {tr('Query name')}{' '}
          <input
            aria-label={tr('Query name')}
            value={query.name}
            maxLength={100}
            onChange={(event) => update({ ...query, name: event.target.value })}
          />
        </label>
        {queries.length > 1 && (
          <button
            onClick={() => {
              change(queries.filter((item) => item.id !== query.id));
              const remaining = { ...errors };
              delete remaining[query.id];
              setErrors(remaining);
              invalid(Object.values(remaining)[0] ?? '');
            }}
          >
            {tr('Remove query')}{' '}
          </button>
        )}
      </div>
      <div className="workload-inputs">
        <label>
          {tr('Query SQL')}{' '}
          <textarea
            aria-label={tr('Workload SQL')}
            spellCheck={false}
            value={query.sql}
            onChange={(event) => update({ ...query, sql: event.target.value })}
          />
        </label>
        <label>
          {tr('Parameter cases')}{' '}
          <textarea
            aria-label={tr('Parameter cases')}
            spellCheck={false}
            value={caseJson}
            onChange={(event) => editCases(event.target.value)}
            aria-invalid={Object.hasOwn(errors, query.id)}
            aria-describedby="case-help"
          />
        </label>
      </div>
      <p id="case-help" className="fine-print">
        {tr(
          'Bind with :name. Each case supplies a label, a positive frequency and a parameters object. Use text + CAST(:name AS INTEGER) for exact 64-bit inputs.',
        )}{' '}
      </p>
      {Object.hasOwn(errors, query.id) && (
        <p className="notice error" role="alert">
          {errors[query.id]}
        </p>
      )}
    </fieldset>
  );
}
