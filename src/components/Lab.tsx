import { useEffect, useState, useRef } from 'react';
import { RotateCcw, ScanSearch, SlidersHorizontal, ArrowRight } from 'lucide-react';
import { tr } from '../i18n';
import { advice, simulate, compareReports, readReport } from '../engine/lab';
import { formatMs } from '../reporting';
import type { Report, WorkloadReport, ComparisonReport } from '../types';
import recorded from '../../docs/case-study/report.json';

export const example = recorded as unknown as WorkloadReport;
const tips: Record<string, [string, string]> = {
  mismatch: [
    'Check the result difference first. For LIMIT, add a unique tie-breaker to ORDER BY and rerun.',
    'Önce sonuç farkını incele. LIMIT için ORDER BY sonuna benzersiz bir sütun ekleyip tekrar çalıştır.',
  ],
  sort: [
    'The candidate uses a temporary B-tree. Try an index ordered by the sort keys after columns filtered by equality. Check the direction of each sort.',
    'Aday planda geçici B ağacı kullanılıyor. İndekste eşitlik koşullarından sonra sıralama sütunlarını aynı yönlerle dene.',
  ],
  scan: [
    'The plan still contains a scan. For a selective filter, test an index starting with the filtered column. A scan can be cheaper when most rows match.',
    'Planda tarama var. Az satır seçen filtrelerde ilgili sütunla başlayan bir indeks dene. Satırların çoğu eşleşiyorsa tarama daha ucuz olabilir.',
  ],
  same: [
    'The access plan did not change. Check column order and selectivity before adding this index.',
    'Erişim planı değişmedi. Bu indeksi eklemeden önce sütun sırasını ve filtrenin seçiciliğini denetle.',
  ],
  cover: [
    'A covering index supplies the requested columns. Compare its size with a narrower index before keeping it.',
    'Kapsayan indeks istenen sütunları sağlıyor. Karar vermeden önce daha dar bir indeksle boyutunu karşılaştır.',
  ],
  search: [
    'SQLite now searches an index. Repeat with a common and a rare value to check how selectivity affects the result.',
    'SQLite indeks araması yapıyor. Seçiciliğin etkisini görmek için sık ve seyrek değerlerle dene.',
  ],
  slower: [
    'The middle half of candidate times is above baseline. Check competing indexes and repeat the run.',
    'Adayın ortadaki %50’lik süreleri daha yüksek. Alternatif indeksleri inceleyip ölçümü tekrarla.',
  ],
  overlap: [
    'Timing ranges overlap. Repeat before interpreting a small difference.',
    'Süre aralıkları örtüşüyor. Küçük farkları yorumlamadan önce ölçümü tekrarla.',
  ],
  space: [
    'Storage increased. Include write costs in your decision.',
    'Depolama alanı arttı. Kararında yazma maliyetini de dikkate al.',
  ],
};
export function Advice({ report }: { report: Report }) {
  const hints = advice(report);
  if (!hints.length) return null;
  return (
    <details className="advice">
      <summary>
        <ScanSearch size={16} />
        {tr('SQL recommendations', 'SQL önerileri')} · {hints.length}
      </summary>
      <ul>
        {hints.map((k) => (
          <li key={k}>{tr(...tips[k])}</li>
        ))}
      </ul>
      <small>
        {tr(
          'Based on the observed plan and samples. Test each change on your data.',
          'Öneriler plana ve örneklere dayanır. Değişiklikleri kendi verinle dene.',
        )}
      </small>
    </details>
  );
}

function Times({ a, b, labels }: { a: number; b: number; labels: [string, string] }) {
  const max = Math.max(a, b, 0.0001);
  return (
    <div className="lab-bars">
      {[a, b].map((value, i) => (
        <div key={i}>
          <div>
            <span>{labels[i]}</span>
            <b>{formatMs(value)} ms</b>
          </div>
          <div className="track">
            <div style={{ width: (100 * value) / max + '%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function lookupWeights(share: number) {
  return [3 * share, share, 4 * (100 - share)];
}

export function Simulator({
  report,
  openRun,
}: {
  report: WorkloadReport;
  openRun?: (weights: number[]) => void;
}) {
  const base = report.cases.map((c) => c.frequency);
  const sample =
    report.cases.length === 3 &&
    base[0] === 3 * base[1] &&
    ['customer-42', 'customer-999', 'latest-100'].every((id, i) => report.cases[i].caseId === id) &&
    report.cases.every((c, i) => c.report?.config.sql === example.cases[i].report?.config.sql) &&
    !report.source;
  const [weights, setWeights] = useState(() => {
    if (report !== example) return base;
    const values = new URLSearchParams(location.search).getAll('mix');
    return values.length === 1 && /^(?:100|[1-9]?\d)$/.test(values[0])
      ? lookupWeights(Number(values[0]))
      : base;
  });
  const [manual, setManual] = useState(!sample);
  const result = simulate(report, weights);
  const percent = Math.round((100 * (weights[0] + weights[1])) / (result?.summary.frequency || 1));
  // Only the public sample slider has a URL representation. Never serialize a user's cases.
  const sharedMix = manual || weights.every((w, i) => w === base[i]) ? null : String(percent);
  useEffect(() => {
    if (report !== example) return;
    const timer = setTimeout(() => {
      const url = new URL(location.href);
      if (sharedMix === null) url.searchParams.delete('mix');
      else url.searchParams.set('mix', sharedMix);
      if (url.href !== location.href) history.replaceState(history.state, '', url);
    }, 150);
    return () => clearTimeout(timer);
  }, [report, sharedMix]);
  function apply(x: number) {
    setManual(false);
    setWeights(lookupWeights(x));
  }
  if (!report.equivalent || !report.summary) return null;
  return (
    <section className="lab" aria-label={tr('Workload simulator', 'İş yükü simülatörü')}>
      <div className="lab-title">
        <SlidersHorizontal size={17} />
        <h2>{tr('What if the workload changes?', 'Sorgu dağılımı değişirse ne olur?')}</h2>
        <button
          onClick={() => {
            setWeights(base);
            setManual(!sample);
          }}
        >
          <RotateCcw size={14} />
          {tr('Reset', 'Sıfırla')}
        </button>
      </div>
      <p>
        {report === example
          ? tr(
              'Recorded sample · 50,000 SQLite orders · 12 Nov 2026',
              'Kayıtlı örnek · 50.000 SQLite siparişi · 12 Kasım 2026',
            )
          : tr('Using the measurements from this report', 'Bu rapordaki ölçümler kullanılıyor')}
      </p>
      <div className="lab-layout">
        <div className="lab-control">
          {sample && !manual ? (
            <>
              <label htmlFor="mix-weight">
                {tr('Customer lookups', 'Müşteri aramaları')}{' '}
                <strong>{tr(percent + '%', '%' + percent)}</strong>
              </label>
              <input
                id="mix-weight"
                type="range"
                min="0"
                max="100"
                value={percent}
                onChange={(e) => apply(+e.target.value)}
              />
              <div className="presets">
                {[20, 50, 80].map((x) => (
                  <button key={x} aria-pressed={percent === x} onClick={() => apply(x)}>
                    {tr(x + '%', '%' + x)}
                  </button>
                ))}
                <button onClick={() => setManual(true)}>
                  {tr('Edit cases', 'Sıklıkları düzenle')}
                </button>
              </div>
              <p>
                {tr(
                  'The two customers share lookups 3 to 1. Latest 100 takes the rest.',
                  'Aramalar iki müşteriye 3’e 1 oranında dağılır. Kalanlar son 100 sipariş sorgusudur.',
                )}
                {report === example && (
                  <>
                    {' '}
                    {tr(
                      'Share this mix using the page URL.',
                      'Bu dağılımı sayfa adresiyle paylaşabilirsin.',
                    )}
                  </>
                )}
              </p>
            </>
          ) : (
            <>
              {report.cases.map((c, i) => (
                <label key={i}>
                  {c.queryName} / {c.label}
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    value={Number.isFinite(weights[i]) ? weights[i] : ''}
                    onChange={(e) => {
                      const v = e.currentTarget.valueAsNumber;
                      setWeights(weights.map((w, j) => (i === j ? v : w)));
                    }}
                  />
                </label>
              ))}
              {sample && (
                <button onClick={() => apply(80)}>
                  {tr('Return to slider', 'Kaydırıcıya dön')}
                </button>
              )}
            </>
          )}
        </div>
        {result ? (
          <div>
            <Times
              a={result.summary.baseline}
              b={result.summary.candidate}
              labels={[tr('Baseline'), tr('Candidate')]}
            />
            <div className="payback" aria-live="polite">
              <b>
                {result.indistinct
                  ? tr('Inconclusive', 'Belirsiz')
                  : result.payback
                    ? result.payback + ' ' + tr('reads')
                    : tr('No payback estimate', 'Geri dönüş tahmini yok')}
              </b>
              <span>
                {result.indistinct
                  ? tr(
                      'Sample ranges overlap for all active cases.',
                      'Tüm etkin örneklerde süre aralıkları örtüşüyor.',
                    )
                  : tr(
                      'Estimated reads to cover the index build',
                      'İndeks maliyetini karşılayan tahmini okuma sayısı',
                    )}
              </span>
            </div>
          </div>
        ) : (
          <p role="alert">
            {tr(
              'Enter whole frequencies from 0 to 1,000,000 with at least one positive value.',
              '0–1.000.000 arasında tam sayı kullan. En az biri pozitif olmalı.',
            )}
          </p>
        )}
      </div>
      {result && (
        <div className="mix-insight">
          <span>
            {tr('Build time', 'Oluşturma süresi')} <b>{formatMs(report.costs.buildMs)} ms</b>
          </span>
          <span>
            {result.saved >= 0
              ? tr('Saved per read', 'Okuma başına kazanç')
              : tr('Added per read', 'Okuma başına ek süre')}{' '}
            <b>{formatMs(Math.abs(result.saved))} ms</b>
          </span>
          {result.summary.baseline > 0 && (
            <span>
              {tr('Change', 'Değişim')}{' '}
              <b>{((-100 * result.saved) / result.summary.baseline).toFixed(1)}%</b>
            </span>
          )}
        </div>
      )}
      <div className="lab-foot">
        <span>
          {tr(
            'Estimate from recorded medians. No new queries or writes. Original exports stay unchanged.',
            'Kayıtlı medyanlardan tahmin edilir. Yeni sorgu veya yazma çalışmaz. Asıl rapor korunur.',
          )}
        </span>
        {openRun && (
          <button disabled={!result} onClick={() => openRun(weights)}>
            {tr('Load this mix', 'Bu dağılımı yükle')} <ArrowRight size={14} />
          </button>
        )}
      </div>
    </section>
  );
}

export function Compare({ reports }: { reports: ComparisonReport[] }) {
  const [picked, setPicked] = useState<(ComparisonReport | null)[]>([
    reports[1] ?? null,
    reports[0] ?? null,
  ]);
  const [errors, setErrors] = useState([false, false]);
  const tokens = useRef([0, 0]);
  function assign(i: number, r: ComparisonReport | null, failed = false) {
    setPicked((old) => old.map((p, j) => (j === i ? r : p)));
    setErrors((old) => old.map((p, j) => (j === i ? failed : p)));
  }
  const [a, b] = picked;
  const result = a && b ? compareReports(a, b) : null;
  return (
    <section className="reference-page report-diff">
      <h1>{tr('Compare reports', 'Raporları karşılaştır')}</h1>
      <p>
        {tr(
          'Compare candidate medians from two runs of the same query or workload. Choose from history or open JSON locally.',
          'Aynı sorgunun veya iş yükünün iki çalıştırmasındaki aday medyanları karşılaştır. Geçmişten seç veya yerel JSON aç.',
        )}
      </p>
      <div className="lab-layout">
        {['A', 'B'].map((label, i) => (
          <div className="pick-report" key={label}>
            <label>
              {tr('Report', 'Rapor')} {label}
              <select
                value={reports.findIndex((r) => r === picked[i])}
                onChange={(e) => {
                  tokens.current[i]++;
                  assign(i, reports[Number(e.target.value)] ?? null);
                }}
              >
                <option value={-1}>
                  {picked[i] && !reports.includes(picked[i]!)
                    ? tr('Imported JSON', 'Yüklenen JSON')
                    : tr('Select run', 'Çalıştırma seç')}
                </option>
                {reports.map((r, j) => (
                  <option key={r.id} value={j}>
                    #{reports.length - j} · {r.config.title} ·{' '}
                    {new Date(r.createdAt).toLocaleTimeString()}
                  </option>
                ))}
              </select>
            </label>
            <input
              type="file"
              aria-label={'JSON ' + label}
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const request = ++tokens.current[i];
                assign(i, null);
                try {
                  if (file.size > 10 * 1024 * 1024) throw Error();
                  const parsed = readReport(await file.text());
                  if (tokens.current[i] === request) assign(i, parsed);
                } catch {
                  if (tokens.current[i] === request) assign(i, null, true);
                }
              }}
            />
            {errors[i] && (
              <p role="alert">
                {tr(
                  'Choose a valid QueryLens report up to 10 MiB.',
                  'En çok 10 MiB boyutunda geçerli QueryLens raporu seç.',
                )}
              </p>
            )}
            {picked[i] && (
              <>
                <p>
                  {picked[i]!.config.title} · {new Date(picked[i]!.createdAt).toLocaleString()}
                </p>
                <pre>{picked[i]!.config.indexes || tr('No new index', 'Yeni indeks yok')}</pre>
              </>
            )}
          </div>
        ))}
      </div>
      {!result ? (
        <p>
          {tr(
            'Run the same SQL twice with different indexes, then return here.',
            'Aynı SQL’i iki farklı indeksle çalıştırıp buraya dön.',
          )}
        </p>
      ) : result.error ? (
        <p className="notice warning" role="alert">
          {result.error === 'failed'
            ? tr(
                'Both reports must have matching results in every case.',
                'İki raporun tüm örnekleri doğrulanmış olmalı.',
              )
            : tr(
                'Use matching data, SQL, parameters, frequencies, sample settings and result shapes.',
                'Veri, SQL, parametreler, sıklıklar, ölçüm ayarları ve sonuç yapısı eşleşmeli.',
              )}
        </p>
      ) : (
        <>
          {result.runtimeChanged && (
            <p className="notice warning">
              {tr(
                'Runtime or SQLite version differs. Timings may not be comparable.',
                'Ortam veya SQLite sürümü farklı. Süreler karşılaştırılabilir olmayabilir.',
              )}
            </p>
          )}
          <Times a={result.first} b={result.second} labels={['A', 'B']} />
          <div className="table-scroll">
            <table>
              <caption>{tr('Candidate median per read', 'Okuma başına aday medyanı')}</caption>
              <thead>
                <tr>
                  <th>{tr('Query / case')}</th>
                  <th>A</th>
                  <th>B</th>
                  <th>{tr('Plan change', 'Plan farkı')}</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.key}>
                    <th>{row.name}</th>
                    <td>{formatMs(row.first)} ms</td>
                    <td>{formatMs(row.second)} ms</td>
                    <td>{row.changed ? tr('Changed', 'Değişti') : tr('Same', 'Aynı')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {tr(
              'Each run verified its own results. Exported previews cannot prove equality across runs. Timings vary with system load.',
              'Her ölçüm kendi sonuçlarını doğrular. Önizlemeler iki çalıştırma arasında eşitliği kanıtlamaz. Süreler sistem yüküne göre değişir.',
            )}
          </p>
        </>
      )}
    </section>
  );
}
