# Phase 10: Build tool Mock Data

**Goal:** Add the second tool, **Mock Data**, in a new **Developer Tools** vault. The user defines one or more tables, links them by primary and foreign keys, sets row counts and options, and generates mock data as JSON, XML, CSV or SQL `INSERT` statements (MySQL, PostgreSQL, MSSQL). The output can be previewed, copied and downloaded. The same generator runs in the browser and behind the tool's API.

**Complexity:** large. New tool (UI, API, shared engine), new vault, CodeMirror shared through Module Federation and moved into `@goblin/ui-kit` (touches Markdown to PDF's imports); no Host UI change.

## Requirements

These move into `tools/mock-data/README.md` in task D0.1.

### Functional

- **Tables:** add, rename, remove tables; each table has columns with a name, a type and its type options, `nullable` (with a null percentage) and `unique`.
- **Names:** table and column names match `^[A-Za-z_][A-Za-z0-9_]{0,63}$`, are unique (tables in the schema, columns in a table), so they are valid in every output format without escaping tricks.
- **Primary key:** exactly one column per table, auto-increment integer or UUID. No composite keys.
- **Foreign key:** a column that references another table's primary key (1-n). Many-to-many is built with a junction table holding two foreign keys. A table may reference itself (e.g. `manager_id`); the first rows get `null`. A cycle between different tables is an error.
- **Row count:** each table has either a fixed row count, or "each parent has N–M children" on one of its foreign keys (N = M gives 1-1). Other foreign keys pick a random existing parent.
- **Column types:** integer and decimal (min, max, decimals), boolean, date/datetime (from, to), UUID, string (length), enum (user list), constant, and semantic types from Faker: full name, first name, last name, email, phone, address, city, country, company, product name, URL, username, sentence, paragraph.
- **Options:** seed (empty = random; same schema + options + seed = same data in the UI and API), data locale (`en`, `vi`; independent of the UI language).
- **Outputs:**
  - JSON: one object keyed by table name, each an array of row objects.
  - XML: `<dataset>` → `<table>` → `<row>`; columns as elements (default, `null` as `xsi:nil="true"`) or as attributes (`null` omitted).
  - CSV: one file per table, RFC 4180, header row, `null` as an empty field.
  - SQL: `INSERT` statements only, parents before children, for MySQL, PostgreSQL or MSSQL with each dialect's quoting, literals and identity handling (e.g. MSSQL `N'…'` strings, `SET IDENTITY_INSERT`, at most 1000 rows per statement; PostgreSQL `setval` after explicit ids). No `CREATE TABLE`.
- **Preview:** a tab per format, pretty-printed and syntax-highlighted; CSV previews one table at a time.
- **Copy and download:** always minified. CSV downloads as a `.zip` with one file per table; CSV copy copies the table shown.
- **Schema file:** export the schema and options as a JSON file and import it back. The file uses the same shape as the API request body.
- **Autosave:** the schema and options are saved in the browser's `localStorage` and restored on the next visit; a **Clear all** button starts over.
- **Sample schema:** on the first visit (nothing saved) the tool opens with a sample: `users`, `products`, and `orders` with 0–5 orders per user, ready to generate.
- **Seed shown:** when the seed is empty, the seed actually used is shown after generating, so the same data can be generated again.
- **Dates:** ISO 8601 in JSON, XML and CSV; each dialect's own literal in SQL.
- **File names:** `mock-data.json`, `mock-data.xml`, `mock-data.<dialect>.sql` (`mysql`, `postgresql`, `mssql`), `mock-data.csv.zip`.
- **API:** `POST /api/tools/mock-data` takes the schema, options and format and returns the generated file. No authentication; the shared WAF rate limit applies.

### Non-functional

- **Limits, the same in the UI and API:** at most 100,000 cells (rows × columns, all tables) checked before generating, and at most 4,400,000 bytes (UTF-8) of minified output checked after generating (before zipping for CSV). This keeps API responses under Vercel's 4.5 MB response limit. Also at most 20 tables and 50 columns per table.
- **Speed:** generating 100,000 cells takes under 2 seconds in the browser and in the function.
- **Privacy:** the UI generates in the browser; the API stores nothing and logs no schema or data.
- **No new infrastructure:** default `maxDuration`, no env vars, no Blob, no cron.

## Tasks

| ID | Task | Description | Depends on | Status |
|---|---|---|---|---|
| D0.1 | Create the tool | `pnpm new-tool mock-data`; manifest (`en`/`vi`), icon, README with the requirements above; new vault `developer-tools` in `host/catalog.config.json`; root README phase links. | — | [x] |
| D0.2 | Shared CodeMirror | Add the CodeMirror core packages to the pnpm catalog and to a new `codeMirrorSingletons` in `@goblin/ui-kit/federation` (ADR 0004); Markdown to PDF and Mock Data use it, so CodeMirror loads once. | — | [x] |
| D0.3 | ui-kit code viewer and clipboard | Move `editorTheme.ts` from Markdown to PDF into ui-kit and add highlight colors for JSON, XML and SQL; add a read-only `CodeViewer` that takes language extensions as a prop; add `useCopyToClipboard` (text through props). Markdown to PDF imports the theme from ui-kit. | D0.2 | [x] |
| D1.1 | Schema model | Zod schemas in `shared/` for tables, columns, types, keys, row counts, options and the request body; name rules and limits. | D0.1 | [x] |
| D1.2 | Schema checks | Duplicate names, exactly one primary key, foreign keys pointing at a primary key, cycle detection, unique columns whose value range is too small; each error has a stable code. | D1.1 | [x] |
| D1.3 | Generator | Topological order, seeded Faker (`en`, `vi`), all column types, nullable and unique, fixed counts and per-parent counts, self-reference; cell limit checked before generating. | D1.2 | [x] |
| D1.4 | Formatters | JSON, XML (element/attribute), CSV, SQL (MySQL, PostgreSQL, MSSQL); minified and pretty modes; byte limit; CSV zip. | D1.3 | [x] |
| D2.1 | API | `POST /api/tools/mock-data`: validate, generate, format, return the file with its content type and file name; errors per API_CONVENTIONS; `openapi.yaml`. | D1.4 | [x] |
| D3.1 | Table editor | Add, edit, remove tables and columns; primary and foreign key selection; type options; validation messages next to the field. | D1.2 | [x] |
| D3.2 | Generate options | Row count mode per table, seed, data locale, Generate button. | D3.1 | [x] |
| D3.3 | Output panel | Format tabs, XML mode, SQL dialect, CSV table picker, pretty preview (first 100 rows per table), Copy, Download; limit errors shown by code. | D1.4, D3.2 | [x] |
| D3.4 | Schema import/export, autosave, sample | Download the schema as JSON; load a file, validate it, show errors; autosave to `localStorage`; Clear all; sample schema on the first visit. | D3.1 | [x] |
| D3.5 | i18n, layout, accessibility | `en` and `vi`, desktop and mobile layout, keyboard use, labels, focus. | D3.1–D3.4 | [x] |
| D4.1 | Tests | Unit tests for checks, generator (seed determinism, key integrity, limits) and each formatter (golden files per format and dialect); API tests for success and each error code; Playwright flow; i18n parity. | D1.1–D3.5 | [x] |
| D4.2 | Deploy | Preview deployment; production after HUMAN REVIEW. | D4.1 | [ ] |

## Test

- Automated, once: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- Every foreign key value in the output exists in the parent table; per-parent counts stay in N–M; same seed gives byte-identical output in the UI and API.
- The SQL output of a sample schema (users, orders, order_items, products, self-referencing employees) runs without errors on MySQL 8, PostgreSQL 16 and SQL Server 2022 in Docker, after creating the tables by hand.
- XML output is well-formed; CSV output parses back to the same rows.
- Markdown to PDF's existing Playwright tests pass after the theme move; opening Markdown to PDF and then Mock Data loads CodeMirror once (Network tab).
- 100,000 cells: time measured in the browser and on the preview deployment; output over 4,400,000 bytes returns `413` from the API and an error in the UI.
- Manual (user): build a schema, generate, preview, copy and download each format, on desktop and mobile, `en` and `vi`.

## Review

- [REVIEW_CHECKLIST.md](../REVIEW_CHECKLIST.md), [TOOL_CONTRACT.md](../design/TOOL_CONTRACT.md), [API_CONVENTIONS.md](../conventions/API_CONVENTIONS.md), [UI_CONVENTIONS.md](../conventions/UI_CONVENTIONS.md).

## AC

- The tool appears on the home page and in the Developer Tools vault.
- A schema with keys generates valid, consistent data in all four formats and three SQL dialects, in the UI and through the API.
- Limits hold in the UI and API; docs and `openapi.yaml` match the code; production runs the tool.

## Verification

- **CI fix:** [PR #1](https://github.com/nmtrong1000/goblin-toolbox/pull/1) passed the full `quality` workflow on a fresh GitHub runner, including lint, format, typecheck, unit tests, Playwright and build. Vercel preview [2AVwKZkwykZ8tda4YfTW2gS9oc8a](https://goblin-toolbox-mds7u9d71-john-does-projects-37100f9f.vercel.app) reached Ready.
- **Production deployment:** merge commit `2a88b30` deployed as [dpl_CXW6br6Bvk6ESneouFPoYGLVTR7D](https://goblin-toolbox-moghfqdb1-john-does-projects-37100f9f.vercel.app), status Ready. The Host, `/tools/mock-data`, `/tools/markdown-to-pdf`, and both tool health endpoints returned `200`. A seeded PostgreSQL SQL generation request also returned `200` with an `INSERT` response.
- **Phase 10 smoke checks:** the earlier production smoke confirmed same-seed SQL responses were byte-identical, invalid input returned `400`, more than 100,000 cells returned `413 TOO_MANY_CELLS`, and the Mock Data Generate flow, Options popover and CodeMirror loaded without page errors. The CI fix only changes Playwright setup. A repeat same-seed comparison against the new deployment could not be completed because DNS resolution failed on the second request.

## Decisions

- Generator location (PLANNING): one engine in `tools/mock-data/shared/`, used by the UI in the browser and by the API.
- Scope (PLANNING): data only; no `CREATE TABLE` or schema design features.
- Limits (PLANNING): 100,000 cells and 4,400,000 bytes of minified output, in the UI and API.
- XML default (PLANNING): columns as elements; attributes as an option.
- API response (PLANNING): the generated file itself with its content type (`application/json`, `application/xml`, `application/sql`, `application/zip` for CSV), not a JSON wrapper.
- ui-kit (PLANNING): the read-only `CodeViewer`, the CodeMirror theme and `useCopyToClipboard` go into `@goblin/ui-kit`; language packs stay in the tool.
- ui-kit (HUMAN REVIEW): the Options popover closes through the existing ui-kit `useDismiss` instead of a tool hook; `useDismiss` gains `outsideEvent: 'click'` for panels whose closing moves the layout. Default stays `pointerdown`, so ColorField and Drawer behave as before.
- Shared CodeMirror (PLANNING): CodeMirror and Lezer become Module Federation singletons now, because later tools will use them at the same version; one download for all tools. DESIGN, see [ADR 0004](../design/decisions/0004_SHARED_CODEMIRROR.md). The spike showed a remote can provide shared packages itself and that every shared package must be a direct dependency of the remote; so CodeMirror goes in a separate `codeMirrorSingletons` used only by tools that use CodeMirror, and the Host does not install it.
- Cycles (DESIGN): every foreign key cycle between different tables is rejected, also when a key in it is nullable. Breaking a cycle would need `UPDATE` statements after the inserts. Self references stay allowed.
- Product name (DESIGN): a `productName` Faker type is added so the sample `products` table has realistic names.
- Seed header (HUMAN REVIEW): the API does not return the seed it used; a caller who needs the same data again sends `options.seed`. The `X-Mock-Data-Seed` header added in DESIGN was removed.
- Deferred (HUMAN REVIEW): Markdown to PDF's API log line has an empty `requestId` because it reads the `x-request-id` header instead of `request.requestId`; this bug predates Phase 10 and moves to a later phase. Fixed after Phase 10 on `fix/request-id-and-mock-data-preview`.
- Engine loading (DESIGN): the UI loads the generator and Faker with a dynamic `import()` on the first Generate.
- Design documents (DESIGN): `tools/mock-data/docs/ENGINE.md`, `UI.md`, `TECH_STACK.md`, `openapi.yaml`.
