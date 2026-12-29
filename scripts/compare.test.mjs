import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./compare.mjs', import.meta.url));
const source = new URL('../examples/customer-workload.qlens.json', import.meta.url);
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'querylens-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const scenario = JSON.parse(readFileSync(source, 'utf8'));
  scenario.source.scale = scenario.settings.scale = 10000;
  scenario.settings.repetitions = 7;
  const input = join(dir, 'example with spaces.json');
  const output = join(dir, 'result');
  const run = () => {
    writeFileSync(input, JSON.stringify(scenario));
    const p = spawnSync(process.execPath, [script, input, '--out', output], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 45000,
    });
    if (p.error) throw p.error;
    return p;
  };
  const read = (file) => readFileSync(join(output, file), 'utf8');
  return { scenario, output, run, read };
}

test('both formats come from one verified workload and cannot overwrite an earlier run', (t) => {
  const { run, read } = fixture(t);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const raw = read('report.json');
  const report = JSON.parse(raw);
  assert.equal(report.equivalent, true);
  assert.equal(report.cases.length, 3);
  assert.ok(read('report.md').includes(report.createdAt));
  assert.match(read('report.md'), /Runtime: Node v/);
  assert.match(read('report.md'), /Weighted mean baseline: <?\d+(?:\.\d{1,3})? ms/);
  assert.equal(run().status, 2);
  assert.equal(read('report.json'), raw);
});
test('a failed case keeps diagnostics, suppresses the aggregate and exits 1', (t) => {
  const { scenario, run, read } = fixture(t);
  scenario.settings.workload[0].sql = 'SELECT missing FROM orders WHERE customer_id=:customer';
  const result = run();
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(read('report.json'));
  assert.equal(report.equivalent, false);
  assert.equal(report.summary, null);
  assert.match(report.cases[0].error, /missing/);
});
test('a single query uses the experiment engine', (t) => {
  const { scenario, run, read } = fixture(t);
  delete scenario.settings.workload;
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(read('report.json')).equivalent, true);
  assert.match(read('report.md'), /QueryLens experiment/);
});
test('different rows fail verification even if both queries finish', (t) => {
  const { scenario, run, read } = fixture(t);
  delete scenario.settings.workload;
  scenario.settings.sql = 'SELECT id FROM orders WHERE customer_id = :customer LIMIT 1';
  // Without ORDER BY, this index can change the first row SQLite returns.
  scenario.settings.indexes = 'CREATE INDEX by_customer_desc ON orders(customer_id, id DESC)';
  const result = run();
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(read('report.json')).equivalent, false);
  assert.match(read('report.md'), /MISMATCH/);
});
test('invalid sample metadata leaves no output directory', (t) => {
  const { scenario, output, run } = fixture(t);
  scenario.source.seed++;
  const result = run();
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /seed/);
  assert.equal(existsSync(output), false);
});
test('a file-based scenario never falls back to generated orders', (t) => {
  const { scenario, output, run } = fixture(t);
  scenario.source = { kind: 'file', name: 'orders.sqlite', sha256: '0'.repeat(64) };
  const result = run();
  assert.equal(result.status, 2);
  assert.match(result.stderr, /generated samples only/);
  assert.equal(existsSync(output), false);
});
