# Mock Data

Belongs to the **Developer Tools** vault. The tool only generates data; it does not design or create database tables.

## Functional requirements

- **Tables:** add, rename and remove tables; each table has columns with a name, a type and its type options, `nullable` (with a null percentage) and `unique`.
- **Names:** table and column names match `^[A-Za-z_][A-Za-z0-9_]{0,63}$` and are unique (tables in the schema, columns in a table, case-insensitive), so they are valid in every output format.
- **Primary key:** exactly one column per table, auto-increment integer or UUID. No composite keys.
- **Foreign key:** a column that references another table's primary key (1-n). Many-to-many is built with a junction table holding two foreign keys. A table may reference itself (e.g. `manager_id`) through a nullable key; the first row gets `null`. A cycle between different tables is an error.
- **Row count:** each table has either a fixed row count, or "each parent has N–M children" on one of its foreign keys (N = M gives 1-1). Other foreign keys pick a random existing parent.
- **Column types:** integer and decimal (min, max, decimals), boolean, date and datetime (from, to), UUID, string (length), enum (user list), constant, and Faker types: full name, first name, last name, email, phone, username, URL, address, city, country, company, product name, sentence, paragraph.
- **Options:** seed (empty = random; the same request and seed give the same data in the UI and API), data locale `en` or `vi` (independent of the UI language).
- **Outputs:**
  - JSON: one object keyed by table name, each an array of row objects.
  - XML: `<dataset>` → `<table>` → `<row>`; columns as elements (default, `null` as `xsi:nil="true"`) or as attributes (`null` omitted).
  - CSV: one file per table, RFC 4180, header row, `null` as an empty field.
  - SQL: `INSERT` statements only, parents before children, for MySQL, PostgreSQL or MSSQL with each dialect's quoting, literals and identity handling. No `CREATE TABLE`.
- **Preview:** a tab per format, pretty-printed and syntax-highlighted, at most 100 rows per table; CSV previews one table at a time.
- **Copy and download:** always minified and complete. CSV downloads as a `.zip` with one file per table; CSV copy copies the table shown.
- **Schema file:** export the schema, options and output choice as a JSON file and import it back. The file is the API request body.
- **Autosave:** the schema, options and output choice are saved in the browser's `localStorage` and restored on the next visit; **Clear all** starts over.
- **Sample schema:** on the first visit the tool opens with `users`, `products` and `orders` (0–5 orders per user), and its output already shown from a prebuilt dataset (seed 1) for the UI language; nothing is generated until Generate.
- **Seed shown:** the seed actually used is shown after generating, so the same data can be generated again.
- **Dates:** ISO 8601 in JSON, XML and CSV; each dialect's own literal in SQL.
- **File names:** `mock-data.json`, `mock-data.xml`, `mock-data.<dialect>.sql` (`mysql`, `postgresql`, `mssql`), `mock-data.csv.zip`.
- **API:** `POST /api/tools/mock-data` takes the schema, options and output choice and returns the generated file. No authentication; the rate limit that all tools share applies.

## Non-functional requirements

- **Limits, the same in the UI and API:** at most 100,000 cells (rows × columns, all tables), checked before generating; at most 4,400,000 bytes (UTF-8) of minified output, checked after generating (before zipping for CSV), which keeps API responses under Vercel's 4.5 MB response limit; at most 20 tables and 50 columns per table.
- **Speed:** generating 100,000 cells takes under 2 seconds in the browser and in the function.
- **Privacy:** the UI generates in the browser and saves only to the user's own `localStorage`; the API stores nothing and logs no schema or data, only metadata (format, tables, cells, bytes, duration).

## Operations

How to deploy, set variables and read logs is in [docs/DEPLOY_RUNBOOK.md](../../docs/DEPLOY_RUNBOOK.md). This tool adds:

- Function settings: default `maxDuration`; no bundled files.
- Environment variables: none.
- Cron jobs: none.

## API examples

Generate PostgreSQL inserts:

```sh
curl -sS -X POST "$BASE_URL/api/tools/mock-data" \
  -H 'content-type: application/json' \
  -o mock-data.postgresql.sql \
  -d '{"schema":{"tables":[{"name":"users","rows":{"mode":"fixed","count":3},"columns":[{"name":"id","nullable":false,"nullPercent":0,"unique":false,"type":{"kind":"primaryKey","strategy":"increment","start":1}},{"name":"email","nullable":false,"nullPercent":0,"unique":true,"type":{"kind":"email"}}]}]},"options":{"seed":42,"locale":"en"},"output":{"format":"sql","dialect":"postgresql"}}'
```

The response body is the file. To get the same data again, send a `seed` in `options`; without one the API picks a random seed and does not return it. Errors use `{ "code", "message" }`. A `429` also has the header `Retry-After` and the field `retryAfterSeconds`: wait that many seconds, then send the request again.

## Design

| Document | Content |
|---|---|
| [ENGINE.md](docs/ENGINE.md) | Request model, checks, generation, formats, limits, errors |
| [UI.md](docs/UI.md) | Layout, schema editor, output panel, persistence, sample schema |
| [TECH_STACK.md](docs/TECH_STACK.md) | Libraries the tool adds |
| [openapi.yaml](docs/openapi.yaml) | API contract |
