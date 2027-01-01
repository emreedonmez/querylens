import { tr } from '../i18n';
import { Table2, Eye, KeyRound, ListFilter } from 'lucide-react';
import type { TableInfo } from '../types';

export function SchemaTree({
  tables,
  selected,
  select,
}: {
  tables: TableInfo[];
  selected: string;
  select: (table: TableInfo) => void;
}) {
  return (
    <nav className="schema-tree" aria-label={tr('Database tables')}>
      {tables.map((table) => (
        <details key={table.name} open={selected === table.name}>
          <summary
            onClick={(event) => {
              event.preventDefault();
              select(table);
            }}
          >
            <span>
              {table.kind === 'view' ? <Eye size={14} /> : <Table2 size={14} />}
              <span className="table-name" title={table.name}>
                {table.name}
              </span>
            </span>
            <span className="table-count">
              {table.rows?.toLocaleString(tr('en-US', 'tr-TR')) ?? 'view'}
            </span>
          </summary>
          <ul>
            {table.columns.map((column) => (
              <li key={column.name}>
                <span title={column.name}>
                  {column.primaryKey && <KeyRound size={11} />}
                  <code>{column.name}</code>
                </span>
                <small>{column.type}</small>
              </li>
            ))}
          </ul>
          {table.indexes.length > 0 && (
            <details className="existing-indexes">
              <summary>
                <ListFilter size={12} />
                {table.indexes.length} {tr('existing')}{' '}
                {table.indexes.length === 1 ? 'index' : 'indexes'}
              </summary>
              {table.indexes.map((index) => (
                <code key={index.name} title={index.sql ?? tr('Constraint index')}>
                  {index.name}
                </code>
              ))}
            </details>
          )}
        </details>
      ))}
    </nav>
  );
}
