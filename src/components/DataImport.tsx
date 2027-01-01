import { tr } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { FileUp, X, LoaderCircle } from 'lucide-react';
import { startTask } from '../workerClient';
import { MAX_CSV_BYTES, MAX_DATABASE_BYTES } from '../engine/imports';
import type { CsvOptions, CsvPreview, CsvType, DatabaseAsset, WorkerTask } from '../types';

export function DataImport({
  current,
  loaded,
  close,
}: {
  current: DatabaseAsset | null;
  loaded: (asset: DatabaseAsset) => void;
  close: () => void;
}) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [options, setOptions] = useState<CsvOptions>({
    delimiter: '',
    table: 'dataset',
    emptyAsNull: true,
  });
  const [append, setAppend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const readToken = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      readToken.current++;
      stop.current?.();
    },
    [],
  );
  function task(value: WorkerTask) {
    stop.current?.();
    setBusy(true);
    setError('');
    try {
      stop.current = startTask(value, (message) => {
        if (message.type === 'progress') return;
        setBusy(false);
        stop.current = null;
        if (message.type === 'error') setError(message.message);
        if (message.type === 'loaded') loaded(message.asset);
        if (message.type === 'preview') {
          setPreview(message.preview);
          setOptions((old) => ({
            ...old,
            delimiter: message.preview.delimiter,
            columns: message.preview.columns,
          }));
        }
      });
    } catch {
      setBusy(false);
      setError(tr('The import worker could not start. Reload the workspace and try again.'));
    }
  }
  async function choose(selected?: File) {
    if (!selected || busy) return;
    setError('');
    setPreview(null);
    setFile(null);
    const csv = /\.(csv|tsv)$/i.test(selected.name);
    const sqlite = /\.(db|sqlite|sqlite3)$/i.test(selected.name);
    if (!csv && !sqlite) {
      setError(tr('Choose a SQLite database (.db, .sqlite, .sqlite3) or a UTF-8 CSV/TSV file.'));
      return;
    }
    if (!selected.size || selected.size > (csv ? MAX_CSV_BYTES : MAX_DATABASE_BYTES)) {
      setError(csv ? tr('CSV/TSV limit: 10 MiB.') : tr('SQLite limit: 25 MiB.'));
      return;
    }
    const token = ++readToken.current;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await selected.arrayBuffer());
      if (token !== readToken.current) return;
      setFile({ name: selected.name, bytes });
      if (sqlite) task({ type: 'sqlite', name: selected.name, bytes });
      else {
        const delimiter = /\.tsv$/i.test(selected.name) ? '\t' : '';
        setOptions({
          delimiter,
          table:
            selected.name
              .replace(/\.[^.]+$/, '')
              .replace(/[^\p{L}\p{N}_]/gu, '_')
              .replace(/^sqlite_/i, 'data_') || 'dataset',
          emptyAsNull: true,
        });
        task({ type: 'csv-preview', bytes, delimiter });
      }
    } catch {
      if (token !== readToken.current) return;
      setBusy(false);
      setError(tr('The file could not be read. Select it again.'));
    }
  }
  return (
    <section className="import-panel" aria-label={tr('Import data')}>
      <div className="panel-title">
        <h2>{tr('Import data')}</h2>
        <button className="icon-button" aria-label={tr('Close import')} onClick={close}>
          <X size={17} />
        </button>
      </div>
      <input
        ref={input}
        id="data-file"
        type="file"
        accept=".db,.sqlite,.sqlite3,.csv,.tsv"
        disabled={busy}
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = '';
        }}
        className="sr-only"
        aria-label={tr('Database or dataset file')}
      />
      <div
        className={`drop-zone ${dragging ? 'dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files.length !== 1) {
            setError(
              tr('Import one file at a time. Add CSV tables sequentially to combine datasets.'),
            );
            return;
          }
          void choose(event.dataTransfer.files[0]);
        }}
      >
        <FileUp size={22} />
        <button onClick={() => input.current?.click()} disabled={busy}>
          {tr('Choose a file')}{' '}
        </button>
        <span>{tr('or drop it here')}</span>
        <small>{tr('SQLite ≤25 MiB · CSV / TSV ≤10 MiB · processed locally')}</small>
      </div>
      {busy && (
        <p role="status" className="loading-line">
          <LoaderCircle size={15} />
          {tr('Reading data…')}{' '}
          <button
            onClick={() => {
              stop.current?.();
              readToken.current++;
              stop.current = null;
              setBusy(false);
            }}
          >
            {tr('Cancel import')}{' '}
          </button>
        </p>
      )}
      {error && (
        <div role="alert" className="notice error">
          {error}
        </div>
      )}
      {preview && file && (
        <div className="csv-preview">
          <div className="import-options">
            <label>
              {tr('Table name')}{' '}
              <input
                value={options.table}
                disabled={busy}
                onChange={(event) => setOptions((old) => ({ ...old, table: event.target.value }))}
              />
            </label>
            <label>
              {tr('Delimiter')}{' '}
              <select
                aria-label={tr('CSV delimiter')}
                value={options.delimiter}
                disabled={busy}
                onChange={(event) => {
                  setPreview(null);
                  task({ type: 'csv-preview', bytes: file.bytes, delimiter: event.target.value });
                }}
              >
                <option value=",">{tr('Comma')}</option>
                <option value=";">{tr('Semicolon')}</option>
                <option value={'\t'}>{tr('Tab')}</option>
                <option value="|">{tr('Pipe')}</option>
              </select>
            </label>
            {current && (
              <label>
                {tr('Destination')}{' '}
                <select
                  aria-label={tr('Import destination')}
                  value={append ? 'append' : 'new'}
                  disabled={busy}
                  onChange={(event) => setAppend(event.target.value === 'append')}
                >
                  <option value="new">{tr('New database')}</option>
                  <option value="append">{tr('Add table to current database')}</option>
                </select>
              </label>
            )}
          </div>
          <div className="table-scroll">
            <table>
              <caption>
                {file.name} · {preview.count.toLocaleString(tr('en-US', 'tr-TR'))}{' '}
                {tr('records · preview of first')} {preview.rows.length}
              </caption>
              <thead>
                <tr>
                  {preview.columns.map((column, i) => (
                    <th key={i} scope="col">
                      <input
                        aria-label={`Column ${i + 1} name`}
                        value={options.columns?.[i]?.name ?? column.name}
                        disabled={busy}
                        onChange={(event) =>
                          setOptions((old) => ({
                            ...old,
                            columns: old.columns!.map((item, j) =>
                              j === i ? { ...item, name: event.target.value } : item,
                            ),
                          }))
                        }
                      />
                      <select
                        aria-label={`Column ${i + 1} type`}
                        value={options.columns?.[i]?.type ?? column.type}
                        disabled={busy}
                        onChange={(event) =>
                          setOptions((old) => ({
                            ...old,
                            columns: old.columns!.map((item, j) =>
                              j === i ? { ...item, type: event.target.value as CsvType } : item,
                            ),
                          }))
                        }
                      >
                        <option>TEXT</option>
                        <option>INTEGER</option>
                        <option>REAL</option>
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((value, j) => (
                      <td key={j} title={value}>
                        {value === '' ? <span className="muted">{tr('empty')}</span> : value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="import-confirm">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={options.emptyAsNull}
                disabled={busy}
                onChange={(event) =>
                  setOptions((old) => ({ ...old, emptyAsNull: event.target.checked }))
                }
              />
              {tr('Empty fields become NULL')}{' '}
            </label>
            <button
              className="primary-button"
              disabled={busy}
              onClick={() =>
                task({
                  type: 'csv-import',
                  name: file.name,
                  bytes: file.bytes,
                  options,
                  base: append ? (current ?? undefined) : undefined,
                })
              }
            >
              {tr('Import dataset')}{' '}
            </button>
          </div>
        </div>
      )}
      <p className="fine-print">
        {tr(
          'Files stay in this session. Existing indexes are preserved; original files are never changed. Explicit report downloads may include result data.',
        )}{' '}
      </p>
    </section>
  );
}
