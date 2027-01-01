import { PGlite } from '@electric-sql/pglite';
import wasm from '@electric-sql/pglite/pglite.wasm?url';
import initdb from '@electric-sql/pglite/initdb.wasm?url';
import data from '@electric-sql/pglite/pglite.data?url';
import { describePlan, queries, indexes, type PgCase, type PgResult } from './postgres';

async function resource(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Missing PostgreSQL resource');
  return response.arrayBuffer();
}
async function run({ size, index, query }: PgCase): Promise<PgResult> {
  if (
    ![10000, 50000].includes(size) ||
    !Number.isInteger(index) ||
    !Number.isInteger(query) ||
    !queries[query] ||
    !indexes[index]
  )
    throw Error('Invalid experiment');
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    resource(wasm).then((x) => WebAssembly.compile(x)),
    resource(initdb).then((x) => WebAssembly.compile(x)),
    resource(data).then((x) => new Blob([x])),
  ]);
  const db = new PGlite({ pgliteWasmModule, initdbWasmModule, fsBundle });
  try {
    await db.waitReady;
    const version = (await db.query<{ server_version: string }>('SHOW server_version')).rows[0]
      .server_version;
    await db.exec(
      'CREATE TABLE orders (id integer PRIMARY KEY,customer_id integer NOT NULL, total_cents integer NOT NULL,created_at timestamp NOT NULL)',
    );
    await db.query(
      "INSERT INTO orders SELECT n, (n * 37 % 1000) + 1, (n * 197 % 100000), TIMESTAMP '2025-01-01' + (n * 13 % 7001) * INTERVAL '1 minute' FROM generate_series(1,$1::integer) AS g(n)",
      [size],
    );
    await db.exec('ANALYZE orders');
    const sql = queries[query];
    async function measure() {
      const plan = describePlan(
        (await db.query<{ 'QUERY PLAN': unknown }>('EXPLAIN (FORMAT JSON) ' + sql)).rows[0][
          'QUERY PLAN'
        ],
      );
      const rows = (await db.query(sql)).rows;
      const times: number[] = [];
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        await db.query(sql);
        times.push(performance.now() - start);
      }
      return { rows, metrics: { plan, median: times.sort((a, b) => a - b)[3] } };
    }
    const first = await measure();
    await db.exec(indexes[index]);
    const second = await measure();
    if (JSON.stringify(first.rows) !== JSON.stringify(second.rows)) throw Error('Results differ');
    return { before: first.metrics, after: second.metrics, version, rows: first.rows.length };
  } finally {
    await db.close();
  }
}
self.onmessage = async (event: MessageEvent<PgCase>) => {
  try {
    self.postMessage({ result: await run(event.data) });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : 'PostgreSQL failed' });
  }
};
