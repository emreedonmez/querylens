import { tr } from '../i18n';
import { useState } from 'react';
import { Plus, X, ArrowUp, ArrowDown } from 'lucide-react';
import type { TableInfo } from '../types';
import { quoteIdentifier } from '../engine/imports';

export function IndexBuilder({
  tables,
  add,
  disabled,
}: {
  tables: TableInfo[];
  add: (sql: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [table, setTable] = useState(tables.find((item) => item.kind === 'table')?.name ?? '');
  const [columns, setColumns] = useState<{ name: string; direction: 'ASC' | 'DESC' }[]>([]);
  const [name, setName] = useState('');
  const current =
    tables.find((item) => item.name === table && item.kind === 'table') ??
    tables.find((item) => item.kind === 'table');
  const indexName =
    name ||
    `idx_${(current?.name ?? 'table').replace(/[^a-zA-Z0-9_]/g, '_')}_${columns.map((column) => column.name.replace(/[^a-zA-Z0-9_]/g, '_')).join('_')}`;
  const sql = current
    ? `CREATE INDEX ${quoteIdentifier(indexName)}\nON ${quoteIdentifier(current.name)} (${columns.map((column) => `${quoteIdentifier(column.name)} ${column.direction}`).join(', ')});`
    : '';
  return (
    <div className="index-builder">
      <button
        className="quiet-button"
        disabled={disabled || !current}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={13} /> : <Plus size={13} />}
        {tr('Build index')}{' '}
      </button>
      {open && current && (
        <div className="builder-fields">
          <label>
            {tr('Table')}{' '}
            <select
              value={current.name}
              onChange={(event) => {
                setTable(event.target.value);
                setColumns([]);
              }}
            >
              {tables
                .filter((item) => item.kind === 'table')
                .map((item) => (
                  <option key={item.name}>{item.name}</option>
                ))}
            </select>
          </label>
          <div className="builder-columns" role="group" aria-label={tr('Index columns')}>
            {current.columns.map((column) => (
              <label className="checkbox-label" key={column.name}>
                <input
                  type="checkbox"
                  checked={columns.some((item) => item.name === column.name)}
                  disabled={
                    columns.length >= 6 && !columns.some((item) => item.name === column.name)
                  }
                  onChange={(event) =>
                    setColumns((old) =>
                      event.target.checked
                        ? [...old, { name: column.name, direction: 'ASC' }]
                        : old.filter((item) => item.name !== column.name),
                    )
                  }
                />
                {column.name}
              </label>
            ))}
          </div>
          {columns.map((column, i) => (
            <div className="index-column-order" key={column.name}>
              <span>
                {i + 1}. {column.name}
              </span>
              <select
                aria-label={`${column.name} sort direction`}
                value={column.direction}
                onChange={(event) =>
                  setColumns((old) =>
                    old.map((item) =>
                      item.name === column.name
                        ? { ...item, direction: event.target.value as 'ASC' | 'DESC' }
                        : item,
                    ),
                  )
                }
              >
                <option>ASC</option>
                <option>DESC</option>
              </select>
              <button
                aria-label={`Move ${column.name} up`}
                disabled={i === 0}
                onClick={() =>
                  setColumns((old) => {
                    const next = [...old];
                    [next[i - 1], next[i]] = [next[i], next[i - 1]];
                    return next;
                  })
                }
              >
                <ArrowUp size={12} />
              </button>
              <button
                aria-label={`Move ${column.name} down`}
                disabled={i === columns.length - 1}
                onClick={() =>
                  setColumns((old) => {
                    const next = [...old];
                    [next[i + 1], next[i]] = [next[i], next[i + 1]];
                    return next;
                  })
                }
              >
                <ArrowDown size={12} />
              </button>
            </div>
          ))}
          <label>
            {tr('Index name')}{' '}
            <input
              value={name}
              placeholder={indexName}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button
            disabled={!columns.length}
            onClick={() => {
              add(sql);
              setOpen(false);
              setColumns([]);
              setName('');
            }}
          >
            {tr('Add definition')}{' '}
          </button>
        </div>
      )}
    </div>
  );
}
