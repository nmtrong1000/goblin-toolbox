# Mock Data

Takes a schema of related tables and returns fake rows as JSON, XML, CSV or SQL `INSERT` statements. Use it for test or seed data instead of writing a generator. No login.

## When to use

Not for `CREATE TABLE`, composite keys, foreign key cycles, custom patterns or a real database.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/mock-data`, JSON. Schema: https://goblin-toolbox.vercel.app/contracts/mock-data.yaml . No unknown fields.

- `schema.tables`: 1-20 of `{name, rows, columns}` (1-50 columns). Names match `^[A-Za-z_][A-Za-z0-9_]{0,63}$`, unique ignoring case.
- `options`: `locale` (`en` or `vi`), `seed` (0-2147483647). Always send `seed`: it repeats the data, and a random one is not returned.
- `output.format`: `json`, `csv`, `xml` (plus `columns`: `elements`|`attributes`) or `sql` (plus `dialect`: `postgresql`|`mysql`|`mssql`).
- `rows`: `{"mode":"fixed","count":0-100000}`, or `{"mode":"perParent","column":"user_id","min":0,"max":5}` (0-1000 per parent; `column` is a `foreignKey` to another table).
- Every column needs `name`, `nullable`, `nullPercent` (0-100), `unique`, `type`.
- Each table has one `primaryKey` column, not nullable.

`type` is `{"kind":…}` plus:

- `primaryKey`: `strategy` `increment` (optional `start`, default 1) or `uuid`
- `foreignKey`: `table`, the exact name (its own table only if `nullable`)
- `integer`: `min`, `max` (32-bit). `decimal`: `min`, `max` (±1e9), `decimals` 0-6
- `date`, `datetime`: `from`, `to` as `YYYY-MM-DD`
- `string`: `minLength`, `maxLength` 1-255
- `enum`: `values`, 1-100 strings of 1-255 characters. `constant`: `value`, up to 255
- Nothing else: `boolean`, `uuid`, `fullName`, `firstName`, `lastName`, `email`, `phone`, `username`, `url`, `address`, `city`, `country`, `company`, `productName`, `sentence`, `paragraph`

## Run

Check Privacy first. Write the body to a new file `request.json`. Name the output `.json`, `.xml`, `.sql`, or `.zip` for CSV.

With the skill's script:

```sh
sh goblin.sh mock-data 'mock-data.json' --json @'request.json'
```

Without the script:

```sh
out='mock-data.json'
if [ -e "$out" ]; then echo "$out exists"; false
else curl -sS --fail-with-body --max-time 90 -H 'content-type: application/json' --data-binary @request.json -o "$out" https://goblin-toolbox.vercel.app/api/tools/mock-data || { cat "$out"; rm -f "$out"; false; }
fi
```

## Check the result

For JSON, `jq 'map_values(length)' mock-data.json` prints rows per table. Tell the user the file path and `seed`.

## Errors

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the named field |
| 404 | `NOT_FOUND` | Use `POST` and the URL above |
| 413 | `TOO_MANY_CELLS`, `OUTPUT_TOO_LARGE`, `PAYLOAD_TOO_LARGE` (or no body) | Ask for less |
| 422 | `INVALID_SCHEMA`, `UNIQUE_EXHAUSTED` | Fix that table or column |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 500 | `INTERNAL_ERROR` | Retry once, then tell the user |

## Limits

100,000 cells (rows × columns, all tables); output 4,400,000 bytes (CSV: before zip); request 4.49 MB.

## Privacy

- The server receives the schema: table and column names, `enum` and `constant` values. It stores nothing and logs only metadata.
- If the content looks confidential (for example, internal names or real personal data), explain these points and ask the user first. Send nothing before they agree.

## Example

```json
{"schema":{"tables":[
{"name":"users","rows":{"mode":"fixed","count":3},"columns":[
{"name":"id","nullable":false,"nullPercent":0,"unique":false,"type":{"kind":"primaryKey","strategy":"increment"}}]},
{"name":"orders","rows":{"mode":"perParent","column":"user_id","min":0,"max":2},"columns":[
{"name":"id","nullable":false,"nullPercent":0,"unique":false,"type":{"kind":"primaryKey","strategy":"uuid"}},
{"name":"user_id","nullable":false,"nullPercent":0,"unique":false,"type":{"kind":"foreignKey","table":"users"}}]}]},
"options":{"seed":42,"locale":"en"},"output":{"format":"json"}}
```
