import { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { describePlan, queries, indexes, type PgResult } from '../engine/postgres';
import { formatMs } from '../reporting';

export function Postgres() {
  const [size, setSize] = useState(10000),
    [query, setQuery] = useState(0),
    [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PgResult | null>(null);
  const stop = useRef<() => void>(() => {});
  const [error, setError] = useState('');
  const [raw, setRaw] = useState('');
  const [plan, setPlan] = useState<string[] | null>(null);
  useEffect(() => () => stop.current(), []);
  function run() {
    setError('');
    setResult(null);
    setBusy(true);
    const message = tr(
      'The local PostgreSQL engine could not start. Check the connection or try a smaller sample.',
      'Yerel PostgreSQL başlatılamadı. Bağlantıyı kontrol et veya küçük örneği dene.',
    );
    try {
      const worker = new Worker(new URL('../engine/pg.worker.ts', import.meta.url), {
        type: 'module',
      });
      const timer = setTimeout(() => {
        stop.current();
        setError(tr('Timed out after 90 seconds.', '90 saniyelik süre doldu.'));
      }, 90000);
      stop.current = () => {
        clearTimeout(timer);
        worker.terminate();
        setBusy(false);
      };
      worker.onerror = () => {
        stop.current();
        setError(message);
      };
      worker.onmessage = (e) => {
        stop.current();
        if (e.data.error) setError(message + ' ' + e.data.error);
        else setResult(e.data.result);
      };
      worker.postMessage({ query, index, size });
    } catch {
      setBusy(false);
      setError(message);
    }
  }
  return (
    <section className="reference-page pg">
      <h1>PostgreSQL</h1>
      <p>
        {tr(
          'Run a real PostgreSQL example in your browser. The first run loads PGlite on demand. Each run starts with a new in-memory database.',
          'Tarayıcında gerçek bir PostgreSQL örneği çalıştır. İlk çalıştırmada PGlite yüklenir. Her denemede bellekte yeni bir veritabanı kurulur.',
        )}
      </p>
      <fieldset
        disabled={busy}
        onChange={() => {
          setError('');
          setResult(null);
        }}
      >
        <label>
          {tr('Query', 'Sorgu')}
          <select value={query} onChange={(e) => setQuery(+e.target.value)}>
            {[
              tr('Customer 42', 'Müşteri 42'),
              tr('Latest 100', 'Son 100'),
              tr('Latest 10 for customer 42', '42 numaralı müşterinin son 10 siparişi'),
            ].map((title, i) => (
              <option value={i} key={title}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr('Index', 'İndeks')}
          <select value={index} onChange={(e) => setIndex(+e.target.value)}>
            {indexes.map((sql, i) => (
              <option value={i} key={sql}>
                {sql.split(' ')[2]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr('Rows')}
          <select value={size} onChange={(e) => setSize(+e.target.value)}>
            <option value="10000">10 000</option>
            <option value="50000">50 000</option>
          </select>
        </label>
      </fieldset>
      <pre>{queries[query] + ';\n' + indexes[index] + ';'}</pre>
      {busy ? (
        <button onClick={() => stop.current()}>{tr('Cancel comparison')}</button>
      ) : (
        <button className="primary-button" onClick={run}>
          {tr('Run PostgreSQL', 'PostgreSQL çalıştır')}
        </button>
      )}
      {busy && (
        <p role="status">
          {tr(
            'Preparing data and measuring two query plans…',
            'Veri hazırlanıyor ve iki sorgu planı ölçülüyor…',
          )}
        </p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div data-testid="pg-result">
          <h2>
            PostgreSQL {result.version} · {result.rows} {tr('matching rows', 'eşleşen satır')}
          </h2>
          {[result.before, result.after].map((m, i) => (
            <div key={i}>
              <strong>
                {i ? tr('Candidate') : tr('Baseline')} · {formatMs(m.median)} ms
              </strong>
              <pre>{m.plan.join('\n')}</pre>
            </div>
          ))}
          <p>
            {tr(
              'Seven timed calls per variant after a warm-up, including result transfer. Baseline first. Compare the plans first. Timings are specific to this browser.',
              'Isınmadan sonra her durum için sonuç aktarımı dahil yedi çağrının medyanı ölçülür. İlk ölçüm indekssizdir. Önce planları incele. Süreler tarayıcıya özgüdür.',
            )}
          </p>
        </div>
      )}
      <h2>{tr('Inspect your own plan', 'Kendi sorgu planını incele')}</h2>
      <p>
        {tr(
          'Paste the JSON value returned by EXPLAIN (FORMAT JSON). The plan stays in this tab. The tree shows estimated rows.',
          'EXPLAIN (FORMAT JSON) çıktısındaki JSON değerini yapıştır. Plan bu sekmede kalır. Ağaç tahmini satır sayılarını gösterir.',
        )}
      </p>
      <textarea
        aria-label="PostgreSQL EXPLAIN JSON"
        maxLength={300000}
        value={raw}
        onChange={(e) => {
          setPlan(null);
          setRaw(e.target.value);
        }}
        placeholder={
          '[{"Plan":{"Node Type":"Seq Scan","Relation Name":"orders","Plan Rows":10000}}]'
        }
      />
      <button
        disabled={!raw.trim()}
        onClick={() => {
          try {
            setPlan(describePlan(JSON.parse(raw)));
          } catch {
            setPlan([]);
          }
        }}
      >
        {tr('Inspect plan', 'Planı incele')}
      </button>
      {plan &&
        (plan.length ? (
          <pre>{plan.join('\n')}</pre>
        ) : (
          <p role="alert">
            {tr(
              'Invalid or oversized PostgreSQL plan.',
              'Geçersiz veya çok büyük PostgreSQL planı.',
            )}
          </p>
        ))}
    </section>
  );
}
