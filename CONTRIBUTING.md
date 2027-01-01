# Contributing

## Pick a first task

- **Try it in the browser.** Open [20% lookups](https://emreedonmez.github.io/querylens/?view=lab&mix=20&lang=en). Expect 68 reads. Select 80%, then reload. Expect 18 reads. These are estimates from the same recorded medians. If you lose the selected mix or find the estimate hard to interpret, [describe the step](https://github.com/emreedonmez/querylens/issues/new?template=simulator.yml). A browser and a few minutes are enough.
- **Change documentation or a test.** Check the [open starter issues](https://github.com/emreedonmez/querylens/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) for current work. Check for an existing PR before starting. Fork the project, branch from `main` and keep the change focused. For the plan reader, start with `npm test -- tests/lab.test.ts` after setup.
- **Work as a pair.** One person can write a small fixture while the other checks the expected output. Compare results, then explain what you verified in the PR. For a jointly written commit, [credit both authors](https://docs.github.com/en/pull-requests/how-tos/commit-changes/creating-a-commit-with-multiple-authors) using the addresses they choose. A GitHub no-reply address works.

Use only built-in examples or fictional data in public issues and pull requests. Leave out imported files, private plans, query text from work and browser storage.

## Türkçe başlangıç

[Türkçe simülatörde](https://emreedonmez.github.io/querylens/?view=lab&mix=20&lang=tr) %20 için 68 okuma görmelisin. %80’i seç ve sayfayı yenile. 18 okuma görüyorsan bağlantı seçimini koruyor. Bir sorun yaşarsan [adımlarını Türkçe yazabilirsin](https://github.com/emreedonmez/querylens/issues/new?template=simulator.yml). Yalnızca hazır örneği kullan. Kendi veritabanını, sorgularını veya raporlarını paylaşma.

Kod veya belge katkısı için [açık başlangıç görevlerinden](https://github.com/emreedonmez/querylens/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) birini seç. Depoyu kendi hesabına çatalla, `main` üzerinden yeni dal aç ve değişikliğini aşağıdaki kontrollerle doğrula. PR açıklamasına ilgili görevi ve denediğin adımları ekle.

## Setup and checks

Use Node 22.12+ or 24+ and install with `npm ci`. Run `npm run check` and `npm run test:e2e` before proposing a change. Browser tests require `npx playwright install chromium webkit` once per environment.

Keep engine logic independent of React. A new experiment must use real SQLite plans and actual timings, verify equal result multisets, have deterministic data and explain its measurement limits. Do not add universal speedup claims or tests that require one query to be faster on every machine.

Changes to data generation require a generator-version bump and updated documentation. Changes to report structure or persistence require a format-version change or a tested migration. Keep queries and index definitions separate; the query path must remain read-only. Handle cancellation by terminating the worker rather than waiting for synchronous WASM to yield.

For UI changes, check keyboard access, error/loading/empty states, reduced motion and 320px through desktop layouts. Charts need an equivalent textual interpretation. Timing results must remain readable without color.

Run `npm run format:check` and `node scripts/check-subpath.mjs` after the production build as well. The Checks workflow runs validation for pushes and pull requests; only a successful push to `main` deploys the tested static assets to GitHub Pages.

## Sharing the recorded example

After updating the recorded case study, run `node scripts/share-preview.mjs` with Playwright Chromium installed. Review `public/index-payback.png` and update the image description in `index.html` if the estimates change. The preview uses the simulator and the checked-in example only. The production subpath check verifies the image URL and dimensions.
