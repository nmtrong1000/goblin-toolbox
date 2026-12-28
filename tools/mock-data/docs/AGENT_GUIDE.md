# Mock Data

Generate test data for one or more related tables with one HTTP call. No login. Do not write a generator.

## When to use

- The user wants fake rows as JSON, XML, CSV or SQL `INSERT` statements (MySQL, PostgreSQL, MSSQL).
- Not supported: `CREATE TABLE`, composite keys, foreign key cycles between tables, custom patterns, and reading or writing a database.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/mock-data` with a JSON body of three objects. Unknown fields are rejected.

- `schema.tables`: 1-20 tables, each with `name`, `rows` and `columns` (1-50). Names match `^[A-Za-z_][A-Za-z0-9_]{0,63}$`, unique ignoring case.
- `options`: `locale` (`en` or `vi`, the language of the data) and `seed` (integer 0-2147483647). Always send a `seed`: the same request gives the same data, and a random seed is not returned.
- `output`: `{"format":"json"}`, `{"format":"csv"}`, `{"format":"xml","columns":"elements"}` (or `"attributes"`), or `{"format":"sql","dialect":"postgresql"}` (or `mysql`, `mssql`).

`rows` is one of:

- `{"mode":"fixed","count":N}`: 0-100000 rows.
- `{"mode":"perParent","column":"user_id","min":0,"max":5}`: each parent gets `min` to `max` rows (0-1000). `column` is a `foreignKey` column of this table that points at another table.

Each column needs all five fields: `name`, `nullable`, `nullPercent` (0-100, used when `nullable`), `unique`, `type`. Each table has exactly one `primaryKey` column, not nullable.

| `type.kind` | Other fields in `type` |
|---|---|
| `primaryKey` | `strategy`: `increment` (optional `start`) or `uuid` |
| `foreignKey` | `table`: exact table name; a column that points at its own table must be `nullable` |
| `integer` | `min`, `max` |
| `decimal` | `min`, `max`, `decimals` (0-6) |
| `date`, `datetime` | `from`, `to` as `YYYY-MM-DD` |
| `string` | `minLength`, `maxLength` (1-255) |
| `enum` | `values`: 1-100 strings |
| `constant` | `value`: a string |
| `boolean`, `uuid`, `fullName`, `firstName`, `lastName`, `email`, `phone`, `username`, `url`, `address`, `city`, `country`, `company`, `productName`, `sentence`, `paragraph` | none |

All fields: https://goblin-toolbox.vercel.app/contracts/mock-data.yaml

## Run

First check the schema for confidential content (see Privacy).

Write the request body to a new file, for example `request.json`. Set `req` and `out`; keep the quotes, and write a `'` in a file name as `'\''`. The `out` extension follows the format: `.json`, `.xml`, `.sql`, or `.zip` for CSV (a zip with one file per table, not CSV text). If `out` exists, ask the user or use another name.

```sh
req='request.json' out='mock-data.json'
tmp=$(mktemp -d) &&
if [ -e "$out" ]; then echo "Not sent: $out exists"; false
elif curl -sS --fail-with-body --max-time 90 -H 'content-type: application/json' --data-binary @"$req" -o "$tmp/response" https://goblin-toolbox.vercel.app/api/tools/mock-data
then mv "$tmp/response" "$out"
else code=$?; cat "$tmp/response" 2>/dev/null; (exit $code)
fi
code=$?; rm -rf "$tmp"; (exit $code)
```

## Check the result

- The command exits with 0. With any other exit code no new file was saved.
- JSON: `jq 'map_values(length)' mock-data.json` prints the rows per table. CSV: `unzip -l` lists one file per table. Do not print the whole file.
- Tell the user where the file is and which `seed` was used.

## Errors

Errors are `{ "code", "message" }`; `message` names the problem.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message`, then send again |
| 413 | `TOO_MANY_CELLS`, `OUTPUT_TOO_LARGE`, `PAYLOAD_TOO_LARGE` | Tell the user which limit was passed; ask for fewer rows or columns |
| 422 | `INVALID_SCHEMA`, `UNIQUE_EXHAUSTED` | Fix the table or column in `message`, then send again |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user.

## Limits

- 100,000 cells (rows × columns, all tables). Output of at most 4,400,000 bytes.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The schema is sent to the server: table and column names, `enum` values and `constant` values. The server stores nothing and logs only metadata (format, row and cell counts, size, time).
- If the schema looks confidential (for example, internal names or real personal data), explain this and ask the user first. Send nothing before they agree.

## Example

```json
{
  "schema": {
    "tables": [
      {
        "name": "users",
        "rows": { "mode": "fixed", "count": 3 },
        "columns": [
          { "name": "id", "nullable": false, "nullPercent": 0, "unique": false, "type": { "kind": "primaryKey", "strategy": "increment" } },
          { "name": "email", "nullable": false, "nullPercent": 0, "unique": true, "type": { "kind": "email" } }
        ]
      },
      {
        "name": "orders",
        "rows": { "mode": "perParent", "column": "user_id", "min": 0, "max": 2 },
        "columns": [
          { "name": "id", "nullable": false, "nullPercent": 0, "unique": false, "type": { "kind": "primaryKey", "strategy": "uuid" } },
          { "name": "user_id", "nullable": false, "nullPercent": 0, "unique": false, "type": { "kind": "foreignKey", "table": "users" } }
        ]
      }
    ]
  },
  "options": { "seed": 42, "locale": "en" },
  "output": { "format": "json" }
}
```
