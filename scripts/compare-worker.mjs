import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';
import initSqlJs from 'sql.js';

// Load the same TypeScript modules as the browser, without a listening server.
const root = fileURLToPath(new URL('../', import.meta.url));
const loader = await createServer({
  root,
  configFile: false,
  envDir: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
});
let result;
try {
  const { parseScenario, applyScenario, MAX_SCENARIO_BYTES } =
    await loader.ssrLoadModule('/src/scenario.ts');
  const file = await stat(workerData);
  if (!file.isFile() || file.size > MAX_SCENARIO_BYTES) {
    throw new Error('Expected a regular scenario file of at most 300 KB.');
  }
  const scenario = parseScenario(await readFile(workerData, 'utf8'));
  if (scenario.source.kind !== 'sample') {
    throw new Error(
      'The CLI supports generated samples only. Open file-based scenarios in the browser.',
    );
  }
  const config = applyScenario(scenario, null);
  const { runWorkload } = await loader.ssrLoadModule('/src/engine/workload.ts');
  const { runExperiment } = await loader.ssrLoadModule('/src/engine/run.ts');
  const { serialize, markdown } = await loader.ssrLoadModule('/src/reporting.ts');
  const pkg = new URL('../node_modules/sql.js/package.json', import.meta.url);
  const sqljs = JSON.parse(await readFile(pkg, 'utf8')).version;
  const run = config.workload ? runWorkload : runExperiment;
  const report = run(
    await initSqlJs(),
    config,
    undefined,
    'Node ' + process.version + ' / ' + process.platform + ' / CLI',
    sqljs,
  );
  result = {
    equivalent: report.equivalent,
    json: serialize(report),
    markdown: markdown(report),
  };
} finally {
  await loader.close();
}
parentPort.postMessage(result);
