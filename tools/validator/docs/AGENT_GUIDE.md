# Validator

Checks a JSON file against a JSON Schema, or checks an OpenAPI 3.0 or 3.1 file (JSON or YAML). Returns `valid` and each error with its place. Use it after you write or change such a file.

## When to use

- Not supported: schema drafts other than 2020-12 and 07, Swagger 2.0, XML, YAML data against a schema, style rules, fixes.
- A `$ref` to another file or URL is not loaded: OpenAPI skips it (`valid: true` does not cover it), a schema gives `INVALID_SCHEMA`.
- A wrong file encoding is not reported; files are read as UTF-8.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/validator` with a JSON body. Unknown fields are rejected.

| Field | Value |
|---|---|
| `kind` | Required. `json-schema` or `openapi` |
| `document` | Required. The text of the file to check |
| `schema` | The schema text. Required for `json-schema`, not allowed for `openapi`. Without `$schema` it is read as draft 2020-12 |

For `openapi`, text starting with `{` is read as JSON, else YAML.

All fields: https://goblin-toolbox.vercel.app/contracts/validator.yaml

## Run

Read Privacy first.

With the skill's script (JSON with a schema, then OpenAPI):

```sh
sh goblin.sh validator 'result.json' --text document='data.json' --text schema='schema.json' --json '{"kind":"json-schema"}' && cat 'result.json'
sh goblin.sh validator 'result.json' --text document='openapi.yaml' --json '{"kind":"openapi"}' && cat 'result.json'
```

The script does not overwrite, so use a new output name for each run.

Without the script (needs `jq`, or build the body with Python or Node):

```sh
req=$(mktemp); out=$(mktemp)
jq -n --rawfile document 'data.json' --rawfile schema 'schema.json' '{kind: "json-schema", document: $document, schema: $schema}' > "$req" &&
curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$req" -o "$out" https://goblin-toolbox.vercel.app/api/tools/validator
code=$?; cat "$out"; rm -f "$req" "$out"; (exit $code)
```

For OpenAPI, the `jq` line is `jq -n --rawfile document 'openapi.yaml' '{kind: "openapi", document: $document}' > "$req" &&`.

## Check the result

Correct only when the command exits with 0 and `valid` is `true`; `valid: false` is not a failed call.

Each error has `path` (a JSON Pointer such as `/users/0/age`; empty is the whole document), `rule` and `message`. Rule `parse` means not correct JSON or YAML: fix `line` first.

Fix all listed errors and run again; new errors can appear. `errors` holds the first 50 at most; `errorCount` is the full number.

Do not change the schema to make the document pass; if it looks wrong, tell the user.

## Errors

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message` |
| 400 | `INVALID_SCHEMA` | The schema is wrong as `message` says. Tell the user |
| 404 | `NOT_FOUND` | Wrong URL |
| 413 | `PAYLOAD_TOO_LARGE`, or no JSON body (`HTTP_413` in the script) | The request is too large. Tell the user |
| 422 | `CHECK_FAILED` | Not checked. Do not resend the same input; tell the user or check a smaller part |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 503 | `BUSY` | Wait 60 seconds, then try once more |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

## Limits

- `document`: 2,000,000 characters. `schema`: 500,000 characters. Whole request body: 4.49 MB.
- A check stops at 10 seconds.

## Privacy

- The full document and schema are sent to the server, and not stored or logged.
- If the content looks confidential (for example passwords, keys or personal data), explain these points and ask the user first. Send nothing before they agree.

## Example

```json
{
  "kind": "json-schema",
  "document": "{ \"age\": \"30\" }",
  "schema": "{ \"type\": \"object\", \"properties\": { \"name\": { \"type\": \"string\" }, \"age\": { \"type\": \"integer\" } }, \"required\": [\"name\"] }"
}
```

The answer has `valid: false` and `errorCount: 2`: `required` (no `name`) and `type` at `/age`.
