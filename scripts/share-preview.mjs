import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';

// Use the same recorded medians and calculation as the interactive simulator.
const report = JSON.parse(await readFile('docs/case-study/report.json', 'utf8'));
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const shares = [80, 20];
const rows = [];
try {
  const { simulate } = await server.ssrLoadModule('/src/engine/lab.ts');
  for (const share of shares) {
    const reads = simulate(report, [3 * share, share, 4 * (100 - share)])?.payback;
    if (!Number.isSafeInteger(reads) || reads <= 0) throw Error('Cannot plot this sample');
    rows.push({ share, reads });
  }
} finally {
  await server.close();
}

const max = Math.max(...rows.map((row) => row.reads));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  await page.setContent(`
    <!doctype html>
    <style>
      body { margin:0; min-height:100vh; color:#f6f9ff; font: 28px Arial,sans-serif;
        background: radial-gradient(ellipse at 104% -20%, #215777, transparent 60%),#0d1d32; }
      main { padding:52px 72px; }
      header, footer, section { display:flex; align-items:center; justify-content:space-between; }
      header { color:#a4c8e5; font-weight:bold; }
      header b { display:flex; align-items:center; gap:15px; color:#68e3ca; font-size:42px; }
      h1 { font-size:65px; letter-spacing:-2.5px; margin:48px 0 12px; }
      p { margin:0 0 42px; color:#bbd1e8; font-size:32px; }
      section { font-size:38px; margin:28px 0; font-weight:bold; }
      section span { width:274px; }
      section b { font-weight:700; width:215px; text-align:right; }
      div { flex:1; background:#233d55; height:34px; border-radius:7px; }
      i { height:100%; display:block; border-radius:7px; background:currentColor; }
      footer { margin-top:50px; padding-top:25px; border-top:2px solid #30485e; font-size:26px; color:#a4bfd9; }
      footer b { color:#f6f9ff; }
    </style>
    <main>
      <header><b><svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round">
      <path d="M4 8h31M4 21h13M4 34h9"/><circle cx="30" cy="27" r="10"/><path d="M37 34l8 9"/></svg>QueryLens</b>
      SQLite · ${Number(report.config.scale).toLocaleString('en-US')} orders</header>
      <h1>When does an index pay for itself?</h1>
      <p>Estimated warm reads to recover the cost of building one index</p>
      ${rows
        .map(
          ({ share, reads }, i) => `
        <section style="color:${i === 0 ? '#68e3ca' : '#ffca81'}">
          <span>${share}% lookups</span>
          <div><i style="width:${(100 * reads) / max}%"></i></div>
          <b>${reads} reads</b>
        </section>`,
        )
        .join('')}
      <footer><b>github.com/emreedonmez/querylens</b><span>Recorded sample · Writes excluded</span></footer>
    </main>`);
  if (
    await page.evaluate(() => document.body.scrollHeight > 640 || document.body.scrollWidth > 1280)
  )
    throw Error('Preview exceeds its frame');
  await page.screenshot({ path: 'public/index-payback.png' });
  console.log('Preview generated from the recorded workload', rows);
} finally {
  await browser.close();
}
