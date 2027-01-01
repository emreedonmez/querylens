# Third-party notices

QueryLens bundles these runtime components. Their original license texts are preserved under `public/legal/` and copied into the static build at `legal/`.

CSV parsing uses Papa Parse (MIT, copyright 2015 Matthew Holt). Its original license is retained in `public/legal/papaparse-LICENSE.txt`.

| Component           | License                                 | Attribution                                                                    |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| React and React DOM | MIT                                     | Meta Platforms, Inc. and affiliates                                            |
| Scheduler           | MIT                                     | Meta Platforms, Inc. and affiliates                                            |
| sql.js              | MIT                                     | 2017 sql.js authors; additional build-file attribution retained in its license |
| SQLite              | Public domain                           | SQLite authors; embedded in the sql.js WebAssembly binary                      |
| Lucide React icons  | ISC, plus MIT for Feather-derived icons | 2026 Lucide Icons and Contributors; 2013-present Cole Bemis                    |

The optional PostgreSQL experiment bundles [PGlite](https://github.com/electric-sql/pglite) (Apache-2.0, see [license](public/legal/pglite-LICENSE.txt)) and PostgreSQL 19 (see [copyright and license](public/legal/postgresql-COPYRIGHT.txt)). The Worker loads the engine only when requested.

Exact package versions are pinned in `package-lock.json`. sql.js contributor names are also retained in `public/legal/sql.js-AUTHORS.txt`. The static build does not load fonts, icons or SQLite from third-party CDNs.

Build and test dependencies (Vite, TypeScript, Vitest, Playwright, axe-core and related packages) are installed through npm; their own distributions include their licenses. They are not shipped as application runtime code.
