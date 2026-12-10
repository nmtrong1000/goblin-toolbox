# Mock Data: engine design

The engine lives in `tools/mock-data/shared/` and is the only place that validates, generates and formats data. The UI runs it in the browser; the API runs the same code in its function. Requirements and limits are in the tool's [README](../README.md); the API contract is in [openapi.yaml](./openapi.yaml).

## Request model

One shape is used by the API body, the exported schema file and the UI's autosave:

```ts
type MockDataRequest = {
  schema: { tables: Table[] };
  options: { seed?: number; locale: 'en' | 'vi' };
  output:
    | { format: 'json' }
    | { format: 'xml'; columns: 'elements' | 'attributes' }
    | { format: 'csv' }
    | { format: 'sql'; dialect: 'mysql' | 'postgresql' | 'mssql' };
};

type Table = {
  name: string;
  rows: { mode: 'fixed'; count: number } | { mode: 'perParent'; column: string; min: number; max: number };
  columns: Column[];
};

type Column = { name: string; nullable: boolean; nullPercent: number; unique: boolean; type: ColumnType };
```

`ColumnType` is a union on `kind`:

| Group | `kind` and options |
|---|---|
| Keys | `primaryKey` (`strategy`: `increment` with `start`, or `uuid`), `foreignKey` (`table`) |
| Numbers | `integer` (`min`, `max`), `decimal` (`min`, `max`, `decimals` 0–6), `boolean` |
| Dates | `date` (`from`, `to` as `YYYY-MM-DD`), `datetime` (same) |
| Text | `string` (`minLength`, `maxLength`, 1–255), `enum` (`values`, 1–100 items), `constant` (`value`), `uuid` |
| Faker | `fullName`, `firstName`, `lastName`, `email`, `phone`, `username`, `url`, `address`, `city`, `country`, `company`, `productName`, `sentence`, `paragraph` |

Zod schemas in `shared/src/schema.ts` define this model and its structural limits; types come from `z.infer`.

| Limit | Value |
|---|---|
| Tables | 1–20 |
| Columns per table | 1–50 |
| Names | `^[A-Za-z_][A-Za-z0-9_]{0,63}$` |
| Fixed row count | 0–100,000 |
| Per-parent `min`, `max` | 0–1,000 |
| `nullPercent` | 0–100 |
| `seed` | integer 0–2,147,483,647 |
| Cells (rows × columns, all tables) | 100,000 |
| Minified output | 4,400,000 bytes (UTF-8) |

## Checks

`checkSchema()` in `shared/src/checks.ts` runs after Zod and returns a list of issues, each with a stable `code` and a path (`table`, optional `column`), so the UI can show them next to the field and the API can name them in its message.

| Code | Rule |
|---|---|
| `DUPLICATE_TABLE` | Table names are unique, case-insensitive |
| `DUPLICATE_COLUMN` | Column names are unique in a table, case-insensitive |
| `PRIMARY_KEY_COUNT` | Exactly one `primaryKey` column per table |
| `PRIMARY_KEY_FLAGS` | A primary key is not nullable (unique is implied) |
| `UNKNOWN_TABLE` | A foreign key references a table that exists |
| `SELF_REFERENCE_NOT_NULLABLE` | A foreign key to its own table is nullable, because the first row has no parent |
| `REFERENCE_CYCLE` | Foreign keys between different tables form no cycle |
| `PER_PARENT_COLUMN` | Per-parent counting names a foreign key column of the same table that does not point at the table itself |
| `INVALID_RANGE` | `min ≤ max` for numbers, lengths, dates and per-parent counts |
| `UNIQUE_TOO_FEW_VALUES` | A unique column can hold the table's row count: integer range, enum size, boolean (2), constant (1), decimal range × 10^decimals, date days; Faker types are only checked while generating |
| `UNIQUE_PARENT_TOO_FEW` | A unique foreign key needs at least as many parent rows as child rows |

Cycles between different tables are rejected rather than broken by a nullable key: breaking a cycle would need `UPDATE` statements after the inserts, which the SQL output does not produce.

## Generation

`generate(request)` in `shared/src/generate.ts`:

1. **Order:** topological sort over foreign keys (self references ignored); ties keep the user's table order. The result is the insert order; output keeps the user's order except SQL.
2. **Row counts:** fixed counts as given; per-parent counts draw `min…max` children for each parent row, in insert order. The cell total is checked here, before any value is generated (`TOO_MANY_CELLS`).
3. **Values:** one seeded Faker instance per request (`new Faker({ locale: [vi or en, en, base] })`, `seed()` with the request seed, or a random seed, which the UI shows and the API does not return). Tables are filled in insert order, rows in order, columns in order, so the same request always draws the same numbers.
   - `primaryKey`: `start + rowIndex`, or `faker.string.uuid()`.
   - `foreignKey`: a random parent primary key; per-parent counting assigns parents in order; self references pick a row before the current one, row 0 gets `null`.
   - `nullable`: before each value, `null` with probability `nullPercent / 100`.
   - `unique`: a value already used is drawn again, up to 50 tries per value, then `UNIQUE_EXHAUSTED` names the column.
   - Dates are drawn between `from` 00:00:00 and `to` 23:59:59 UTC.
4. **Result:** `Dataset = { seed, tables: [{ name, columns: [{ name, value }], rows: Value[][] }], insertOrder }`, where `value` is `number`, `decimal`, `boolean`, `string`, `date` or `datetime` and tells formatters how to write a cell.

## Formats

`formatDataset(dataset, output, { pretty, rowLimit })` in `shared/src/format/`. `pretty` is for the preview only; copy, download and the API always use minified output. `rowLimit` cuts each table for the preview.

| Format | Shape | `null` | Dates | Booleans |
|---|---|---|---|---|
| JSON | `{ "<table>": [ { "<column>": value } ] }` | `null` | ISO 8601 (`2025-03-14`, `2025-03-14T08:21:00Z`) | `true`/`false` |
| XML | `<?xml …?><dataset><table><row>…</row></table></dataset>`; elements mode: `<column>value</column>`; attributes mode: `<row column="value"/>` | elements: `<column xsi:nil="true"/>` (namespace on `dataset`); attributes: omitted | ISO 8601 | `true`/`false` |
| CSV | One file per table, header row, RFC 4180 quoting, CRLF | empty field | ISO 8601 | `true`/`false` |
| SQL | `INSERT INTO t (cols) VALUES (…),(…);` in insert order, at most 1000 rows per statement | `NULL` | see below | see below |

Decimals are written with exactly `decimals` digits in XML, CSV and SQL; JSON writes them as numbers.

SQL dialects:

| | MySQL | PostgreSQL | MSSQL |
|---|---|---|---|
| Identifiers | `` `name` `` | `"name"` | `[name]` |
| Strings | `'…'`, `'` → `''`, `\` → `\\` | `'…'`, `'` → `''` | `N'…'`, `'` → `''` |
| Booleans | `1`/`0` | `TRUE`/`FALSE` | `1`/`0` |
| Date / datetime | `'2025-03-14'` / `'2025-03-14 08:21:00'` | same as MySQL | `'20250314'` / `'2025-03-14T08:21:00'`: the two forms SQL Server reads the same under every `DATEFORMAT` and `LANGUAGE` |
| Increment primary key | inserted as given | `OVERRIDING SYSTEM VALUE`, then `SELECT setval(pg_get_serial_sequence(…), MAX(id))` per table | `SET IDENTITY_INSERT [t] ON;` … `OFF;` per table, each behind `IF OBJECTPROPERTY(OBJECT_ID(N'[t]'), 'TableHasIdentity') = 1` so a table without `IDENTITY` also works |

Pretty SQL puts each row on its own line; minified SQL puts each statement on one line.

## Limits on output

`utf8Length()` counts bytes without encoding the string. The minified output of the chosen format (all CSV files together, before zipping) must stay at or under 4,400,000 bytes, otherwise `OUTPUT_TOO_LARGE`. The preview is limited to 100 rows per table and is never measured against the limit.

## Files

`toOutputFile(dataset, output)` returns `{ fileName, contentType, body }`:

| Format | File name | Content type | Body |
|---|---|---|---|
| JSON | `mock-data.json` | `application/json` | text |
| XML | `mock-data.xml` | `application/xml` | text |
| CSV | `mock-data.csv.zip` | `application/zip` | zip (fflate) with `<table>.csv` per table |
| SQL | `mock-data.<dialect>.sql` | `application/sql` | text |

## Errors

`MockDataError` carries one of these codes; the API maps them to HTTP statuses and the UI translates them.

| Code | When | API status |
|---|---|---|
| `INVALID_REQUEST` | Zod rejects the body | 400 |
| `INVALID_SCHEMA` | `checkSchema()` finds issues; the message names the first one | 422 |
| `TOO_MANY_CELLS` | More than 100,000 cells | 413 |
| `UNIQUE_EXHAUSTED` | A unique column ran out of new values | 422 |
| `OUTPUT_TOO_LARGE` | Minified output above 4,400,000 bytes | 413 |

## Modules

| File | Content |
|---|---|
| `schema.ts` | Zod schemas, limits, inferred types |
| `checks.ts` | `checkSchema()` and issue codes |
| `order.ts` | Topological sort |
| `values.ts` | One value generator per column kind |
| `generate.ts` | Row counts, cell limit, dataset |
| `format/json.ts`, `format/xml.ts`, `format/csv.ts`, `format/sql.ts`, `format/index.ts` | Formatters and `formatDataset()` |
| `output.ts` | Byte limit, `toOutputFile()`, zip |
| `errors.ts` | `MockDataError` and codes |
