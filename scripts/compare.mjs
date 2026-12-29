import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { parseArgs } from 'node:util';

const usage = 'Usage: node scripts/compare.mjs <sample.qlens.json> --out <new-directory>';

async function compare(input) {
  const worker = new Worker(new URL('./compare-worker.mjs', import.meta.url), {
    workerData: resolve(input),
  });
  try {
    return await new Promise((resolveRun, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Comparison timed out after 30 seconds.')),
        30000,
      );
      worker.once('message', (result) => {
        clearTimeout(timer);
        resolveRun(result);
      });
      worker.once('error', reject);
      worker.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error('Comparison stopped before returning a report (exit ' + code + ').'));
      });
    });
  } finally {
    await worker.terminate();
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { out: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(usage);
    return 0;
  }
  if (positionals.length !== 1 || !values.out?.trim()) throw new Error(usage);

  const result = await compare(positionals[0]);
  const output = resolve(values.out);
  // Claim a fresh directory only after the worker returns a complete report.
  await mkdir(output);
  await writeFile(join(output, 'report.json'), result.json + '\n', { flag: 'wx' });
  await writeFile(join(output, 'report.md'), result.markdown + '\n', { flag: 'wx' });
  console.log('Wrote report.json and report.md in ' + output);
  if (!result.equivalent) {
    console.error('Verification failed. Check the report for failed cases or unequal results.');
    return 1;
  }
  console.log('Verified matching results.');
  return 0;
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(e.code === 'EEXIST' ? 'Output already exists. Choose a new directory.' : e.message);
  process.exitCode = 2;
}
