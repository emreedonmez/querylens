# QueryLens

[![Checks](https://github.com/emreedonmez/querylens/actions/workflows/checks.yml/badge.svg)](https://github.com/emreedonmez/querylens/actions/workflows/checks.yml)

**Does this index pay for itself?** QueryLens runs the same SQLite workload on two copies of a database, builds candidate indexes on one copy, and checks that both return the same rows. The report shows which query plans changed, which queries gained or lost time, and how many warm reads it would take to recover the index build cost at the specified mix.

[Try the simulator](https://emreedonmez.github.io/querylens/?view=lab) · [Türkçe](https://emreedonmez.github.io/querylens/?view=lab&lang=tr) · [PostgreSQL lab](https://emreedonmez.github.io/querylens/?view=postgres) · [Compare reports](https://emreedonmez.github.io/querylens/?view=compare)

[Open the workbench](https://emreedonmez.github.io/querylens/) · [Try the 50,000-order example](https://emreedonmez.github.io/querylens/?example=customer-workload) · [Read the measured case study](docs/case-study/README.md)

![A three-case workload showing each query's contribution, the estimated build payback, and the change from a scan to an indexed search](docs/screenshots/workload-results.png)

## What if the workload changes?

[![Adjusting the share of customer lookups in the index simulator](docs/screenshots/simulator.png)](https://emreedonmez.github.io/querylens/?view=lab)

In the [recorded SQLite run](docs/case-study/report.json), building the index cost 28.95 ms. Set customer lookups to 80% in the simulator and the estimate is 18 warm reads to recover that cost. At 20%, it takes 68 reads. Both estimates reuse the same measured medians. The mix is hypothetical and excludes writes.

- Compare [80% lookups](https://emreedonmez.github.io/querylens/?view=lab&mix=80) and [20% lookups](https://emreedonmez.github.io/querylens/?view=lab&mix=20). Move the slider and share the address. Only the built-in example's slider uses `mix` (an integer from 0 to 100). Manual frequencies and imported reports stay out of the URL.
- Choose **Load this mix** to review the scenario, then **Run comparison** to measure it on your device. A zero-frequency case is omitted from the new run. Editing a simulation leaves the source report unchanged.
- In **SQL recommendations**, check for a remaining scan, a temporary sort, overlapping timings or extra storage. These hints describe plan evidence. Test a change before adopting it.
- Open **Compare** to select history entries or import two QueryLens JSON reports (10 MiB each). It compares candidate times and plan changes for compatible inputs. Each run verifies its own rows. A preview cannot prove equality across runs.
- Switch between English and Turkish using the language selector. SQL, data, engine messages and portable exports keep their original form.

## PostgreSQL in the browser

Choose one of three queries, three indexes and two dataset sizes. PGlite runs the selected SQL in a fresh in-memory worker, checks all returned rows, and reports the median of seven timed calls per variant after warm-up. The initial query runs before index creation. These measurements include transfer and are separate from the alternating SQLite protocol. The engine downloads only on request and has a 90-second limit.

For your own PostgreSQL query, paste the JSON value from **EXPLAIN (FORMAT JSON)** into the plan inspector. It shows estimated rows and operations without connecting to a server. Plans may contain private schema details. The inspector keeps the data in this tab. No PostgreSQL server on hand? Try the [synthetic plan inspector example](docs/POSTGRES-PLAN-EXAMPLE.md).

## Try an index decision

Open the linked example, select **Apply scenario**, then **Run comparison**. The sample contains 50,000 orders, two customer lookups and a query for the 100 most recent orders. All three share a candidate index on `orders(customer_id)`.

1. In **Index impact**, select a customer lookup. Open **Plan changes** to see the scan SQLite replaced with an index search.
2. Select **Recent orders / Latest 100**. Its sort uses a different column. Compare its plan and contribution with the lookups.
3. Change a case frequency and run again. The weighted result now describes your chosen mix. **JSON** exports the raw measurements and **Markdown** exports a readable report.

The [recorded experiment](docs/case-study/report.json) includes the environment, plans and samples. Its declared frequencies are illustrative. Timings will vary on your machine.

## Bring your own data

Use **Import data** to open a standalone SQLite database or preview a CSV/TSV dataset. Existing indexes are present on both database copies. You can append a dataset as a table and save the resulting SQLite file. Original files stay untouched.

| Input             | Supported scope                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| SQLite            | Up to 25 MiB and 100 tables or views. Use a checkpointed file with all committed data in the main database.                            |
| UTF-8 CSV / TSV   | Up to 10 MiB, 100,000 records, 128 columns and 2 million cells. Review delimiter, column types and empty-field handling before import. |
| Single comparison | One read-only `SELECT` or `WITH` query and up to four candidate indexes. Build simple, composite or restricted partial indexes.        |
| Workload          | Up to eight queries, eight parameter cases per query and 24 cases in total. Each case has named bindings and an execution frequency.   |

SQLite runs in WebAssembly inside a disposable browser worker. Imported data and file-based reports stay in session memory. Scenario files contain settings and a source fingerprint. Replaying a file-based scenario requires the matching database. Review SQL, parameter values and downloaded reports before sharing them. [Security and privacy](SECURITY.md)

## Read the evidence

- **Correctness.** Compare complete result multisets within the verification budget, preserving duplicates, blobs and large SQLite INTEGER values. A failed or mismatched workload case suppresses aggregate estimates.
- **Plans.** Inspect the raw SQLite plan trees and a count of added or removed operations. The comparison ignores planner node renumbering and flags order or nesting changes when the operations match.
- **Timing and cost.** After warm-up and calibration, alternate baseline and candidate runs. Inspect per-case medians, raw samples, storage and build cost. The payback estimate covers warm reads at the declared frequencies. Write maintenance, durable I/O and concurrency require separate measurements.
- **Reproducibility.** Save SQL, parameters, indexes and source identity in a versioned scenario. The bundled sample pins the generator, seed and scale. Reports record the engine version and measurement settings.

[Measurement protocol and formulas](docs/MEASUREMENT.md) · [Example scenario](examples/customer-workload.qlens.json)

## Run locally

Use Node.js 24 or a supported version from 22.12 onward.

```sh
git clone https://github.com/emreedonmez/querylens.git
cd querylens
npm ci
npm run dev
```

Open the URL printed by Vite. On Windows, `OPEN-QUERYLENS.cmd` can install dependencies, build the app and open a local preview. To build manually, run `npm run build` followed by `npm run preview`.

## Replay a scenario from the terminal

After `npm ci`, run the checked-in example from the repository root.

```sh
npm run compare -- examples/customer-workload.qlens.json --out orders-report
```

Open `orders-report/report.md` to read the plans and weighted timings. Use `orders-report/report.json` for the raw measurements from the same run. The customer index should change the lookup plans. Look at the latest-orders case to see why the index does little for a query sorted by creation date.

You can also export a scenario from the browser using **Save scenario**. The command accepts single queries and workloads built on the generated sample. File-based scenarios still require their matching database in the browser. Review the SQL before running a scenario and check reports for sensitive values before sharing them.

| Exit code | Meaning                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------- |
| `0`       | Results match. Timing differences do not affect the exit code.                                     |
| `1`       | A case failed or returned different results. Inspect the reports before making performance claims. |
| `2`       | Invalid input, setup or output error, or the 30-second comparison limit was reached.               |

Choose a **new** output directory under an existing parent for each run. The CLI refuses to replace an existing directory. Run `npm run test:cli` to exercise the command on its own.

## Check performance in GitHub Actions

After generating reports, run

```sh
npm run perf:check -- orders-report/report.json
npm run perf:check -- orders-report/report.json --percent 25 --min-ms 0.5 --strict
```

The [workflow](.github/workflows/checks.yml) adds a numeric summary to each Actions run. It compares the candidate median with the baseline for each case **in the same run**. It flags increases exceeding both thresholds. The defaults are 25% and 0.5 ms. Missing or unverified results fail the check. A median below timer resolution is marked separately. On shared runners, timing is advisory. Use `--strict` to exit 1 for flagged timings on stable hardware. Invalid reports or thresholds return 2. SQL, parameters and row contents are excluded from the summary.

## Try it with a teammate

Send [the 20% mix](https://emreedonmez.github.io/querylens/?view=lab&mix=20&lang=en) to a teammate. Ask them to change the customer share to 80% and explain why the payback changes even though the index stays the same. [Report a simulator problem](https://github.com/emreedonmez/querylens/issues/new?template=simulator.yml) · [Find a first task](https://github.com/emreedonmez/querylens/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) · [Contribution guide in English and Turkish](CONTRIBUTING.md)

Try the [customer workload](https://emreedonmez.github.io/querylens/?example=customer-workload) and [tell me where the comparison became unclear](https://github.com/emreedonmez/querylens/issues/new?template=workbench-feedback.yml). Use only the built-in example. Issues are public.

## Architecture and tests

React and TypeScript handle editing, file selection and report display. The [engine](src/engine) handles schema inspection, bound SQL execution and paired measurements. The [worker client](src/workerClient.ts) enforces a 30-second wall-clock limit and cancels synchronous SQLite work by terminating its worker.

```sh
npm run check
npx playwright install chromium webkit
npm run test:e2e
node scripts/check-subpath.mjs
npm run format:check
```

GitHub Actions builds a clean checkout, exercises the production bundle in Chromium and WebKit, verifies the worker and WASM under a repository subdirectory, and deploys the tested build to Pages. To regenerate the documented Node/WASM case study, run `node scripts/case-study.mjs`. [Workflow results](https://github.com/emreedonmez/querylens/actions/workflows/checks.yml)

[MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Contributing](CONTRIBUTING.md)
