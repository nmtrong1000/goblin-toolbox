# Validator

Check a JSON file against a JSON Schema, or check an OpenAPI file, with one HTTP call. No login. The same input always gives the same list of errors, with the place of each error.

## When to use

- You wrote or changed a JSON file (config, data) that has a JSON Schema, and you want to know if it is correct. Supported: draft 2020-12 and draft 07.
- You wrote or changed an OpenAPI 3.0 or 3.1 file, in JSON or YAML.
- Not supported: other schema drafts, Swagger 2.0, schemas at a URL, XML, YAML data against a schema, and style rules. The tool does not fix the file.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/validator` with a JSON body. Unknown fields are rejected.

| Field | Required | Value |
|---|---|---|
| `kind` | yes | `json-schema` or `openapi` |
| `document` | yes | The text of the file to check, as a string |
| `schema` | only for `json-schema` | The text of the JSON Schema, as a string. Without `$schema` it is read as draft 2020-12 |

For `openapi`, do not send `schema`. A text that starts with `{` is read as JSON, any other text as YAML.

All fields: https://goblin-toolbox.vercel.app/contracts/validator.yaml

## Run

First check the files for confidential content (see Privacy).

Replace the file names; keep the quotes, and write a `'` in a file name as `'\''`. Do not paste a file into the command.

JSON file `data.json` with the schema `schema.json`:

```sh
tmp=$(mktemp -d) &&
iconv -f utf-8 -t utf-8 'data.json' > /dev/null &&
iconv -f utf-8 -t utf-8 'schema.json' > /dev/null &&
jq -n --rawfile document 'data.json' --rawfile schema 'schema.json' '{kind: "json-schema", document: $document, schema: $schema}' > "$tmp/request.json" &&
curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$tmp/request.json" -o "$tmp/response.json" https://goblin-toolbox.vercel.app/api/tools/validator
code=$?; cat "$tmp/response.json" 2>/dev/null; rm -rf "$tmp"; (exit $code)
```

OpenAPI file `openapi.yaml`:

```sh
tmp=$(mktemp -d) &&
iconv -f utf-8 -t utf-8 'openapi.yaml' > /dev/null &&
jq -n --rawfile document 'openapi.yaml' '{kind: "openapi", document: $document}' > "$tmp/request.json" &&
curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$tmp/request.json" -o "$tmp/response.json" https://goblin-toolbox.vercel.app/api/tools/validator
code=$?; cat "$tmp/response.json" 2>/dev/null; rm -rf "$tmp"; (exit $code)
```

The command prints the result, because it has at most 50 errors. Do not print the files. If `iconv` fails, the file is missing or not UTF-8: tell the user. Without `jq`, build `request.json` with Python or Node instead.

## Check the result

The result is `{ "valid", "errorCount", "errors" }`. The file is correct only when the command exits with 0 and `valid` is `true`. `valid: false` is a normal answer, not a failed call.

Each error has:

- `path`: the place in the file, as a JSON Pointer. `/users/0/age` is the field `age` of the first item in `users`. An empty path is the whole document.
- `rule`: the broken rule, for example `required`, `type`, `enum` or `$ref`.
- `message`: what was expected.
- `line`: only for the rule `parse`. The file is not correct JSON or YAML; fix this line first.

Then:

1. Fix all errors in the list, not only the first one.
2. Run the command again. Repeat until `valid` is `true`. New errors can appear after a fix.
3. If `errorCount` is more than 50, only the first 50 are in `errors`.

Never change the schema to make the document pass. If the schema looks wrong, tell the user.

## Errors

Errors are `{ "code", "message" }`, and the command exits with a code other than 0.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message`, then send again |
| 400 | `INVALID_SCHEMA` | The schema is wrong at the place in `message`. Tell the user |
| 413 | `PAYLOAD_TOO_LARGE` or not JSON | The files are too large. Tell the user |
| 422 | `CHECK_FAILED` | The check did not finish, so the file is not checked. Do not send the same input again. Tell the user, or check a smaller part |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 503 | `BUSY` | Too many checks are running. Wait 60 seconds, then try once more |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user. Do not say that the file is correct.

## Limits

- `document`: 2,000,000 characters. `schema`: 500,000 characters. The whole request body: 4.49 MB.
- A check stops after 10 seconds.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The full text of the document and the schema is sent to the server. It is not stored and not logged.
- If a file looks confidential (for example, it has passwords, keys or personal data), explain this and ask the user first. Send nothing before they agree.

## Example

```json
{
  "kind": "json-schema",
  "document": "{ \"age\": \"30\" }",
  "schema": "{ \"type\": \"object\", \"properties\": { \"name\": { \"type\": \"string\" }, \"age\": { \"type\": \"integer\" } }, \"required\": [\"name\"] }"
}
```

The answer has `valid: false` and `errorCount: 2`: the rule `required` with an empty path (`name` is missing) and the rule `type` at `/age` (it must be an integer).
