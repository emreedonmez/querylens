import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

// Test-only fixture verifies relative assets without relying on Vite's fallback.
const root = resolve('dist');
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  if (!url.pathname.startsWith('/querylens/')) {
    response.writeHead(404).end();
    return;
  }
  const file = resolve(
    root,
    decodeURIComponent(url.pathname.slice('/querylens/'.length)) || 'index.html',
  );
  if (!file.startsWith(root + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const content = await readFile(file);
    response
      .writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
      .end(content);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Social crawlers see the initial document, before the React app mounts.
  const response = await page.goto(`http://127.0.0.1:${server.address().port}/querylens/`);
  const preview = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
  if (
    preview.origin !== 'https://emreedonmez.github.io' ||
    !preview.pathname.startsWith('/querylens/') ||
    !(await response.text()).includes(preview.href)
  )
    throw Error('Expected a static, absolute Pages preview URL');
  const png = await page.request.get(new URL(preview.pathname, page.url()).href);
  const data = await png.body();
  if (
    !png.ok() ||
    data.toString('ascii', 1, 4) !== 'PNG' ||
    data.readUInt32BE(16) !== 1280 ||
    data.readUInt32BE(20) !== 640 ||
    data.length >= 1_000_000
  )
    throw Error('Missing, oversized or incorrectly sized share card');
  await page.getByRole('button', { name: /Run comparison/ }).click();
  await page.getByText('Results verified', { exact: true }).waitFor({ timeout: 30000 });
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(
    'PASS: production app, worker and WASM run beneath /querylens/ on a plain static server.',
  );
} finally {
  await browser.close();
  server.close();
}
