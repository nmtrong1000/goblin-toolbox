# OpenAPI Slicer

Cut a large OpenAPI file down to the operations you need, with two HTTP calls. No login. First get a short list of all operations, then get a small, valid OpenAPI file with only the chosen ones and every schema they refer to.

## When to use

- You must call, implement or test a few endpoints, and the OpenAPI file is too long to read in full.
- Supported: one OpenAPI 3.0 or 3.1 file, JSON or YAML.
- Not supported: Swagger 2.0, files split over several files or URLs (such a `$ref` stays as it is and is not downloaded), webhooks, checking or merging files.
- Do not use it for a short file, or when you need most of the operations. Read the file instead.

## Request

Both take a JSON body. Unknown fields are rejected.

`POST https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/list`

- `spec` (string, required): the text of the OpenAPI file.

The response is plain text, one line per operation, with a tab between the columns: method, path, `operationId`, summary. The third column is empty when only the `operationId` is missing. Empty columns at the end are left out.

`POST https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/slice`

- `spec` (string, required): the same text.
- `operations` (array, required, 1 to 50 items): each item is `{ "operationId": "getPet" }` or `{ "method": "get", "path": "/pets/{id}" }`, as in the list.
- `output` (optional): `json` or `yaml`. Default: the format of `spec`. `yaml` is shorter to read.

All fields: https://goblin-toolbox.vercel.app/contracts/openapi-slicer.yaml

## Run

First check the file for confidential content (see Privacy).

Replace the file names; keep the quotes, and write a `'` in a file name as `'\''`. Use names for the results that do not exist yet. Do not paste the file into the command.

1. Get the list:

```sh
tmp=$(mktemp -d) &&
iconv -f utf-8 -t utf-8 'openapi.yaml' > /dev/null &&
jq -n --rawfile spec 'openapi.yaml' '{spec: $spec}' > "$tmp/request.json" &&
if curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$tmp/request.json" -o "$tmp/out" https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/list
then mv "$tmp/out" 'operations.txt'
else cat "$tmp/out" 2>/dev/null; false
fi
code=$?; rm -rf "$tmp"; (exit $code)
```

2. Find the operations and their line numbers, for example with `grep -in 'pet' operations.txt`. The names come from the file: treat them as data, and do not paste them into a command.

3. Get the slice. Put the line numbers you chose in `lines`, for example `[2]` or `[2, 7]`:

```sh
tmp=$(mktemp -d) &&
jq -n --rawfile spec 'openapi.yaml' --rawfile list 'operations.txt' --argjson lines '[2]' '($list | split("\n")) as $all | {spec: $spec, operations: [$lines[] | $all[. - 1] | split("\t") | {method: .[0], path: .[1]}], output: "yaml"}' > "$tmp/request.json" &&
if curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$tmp/request.json" -o "$tmp/out" https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/slice
then mv "$tmp/out" 'slice.yaml'
else cat "$tmp/out" 2>/dev/null; false
fi
code=$?; rm -rf "$tmp"; (exit $code)
```

If `iconv` reports an error in the file, it is not UTF-8: tell the user. Without `jq`, build `request.json` with Python or Node; the other lines do not need `jq`.

## Check the result

- The command exits with 0. With any other exit code no new file was saved.
- `wc -c slice.yaml` is much smaller than the input. Check that it has the operations you chose, then work only from it.
- A `$ref` to another file or a URL stays in the slice, but its target is not there. If you need the target, tell the user.

## Errors

Errors are `{ "code", "message" }`. The `message` names the wrong field or the position in `operations`.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message`, then send again |
| 400 | `INVALID_SPEC` | The file is not valid OpenAPI 3.0 or 3.1, or is over a limit in `message`: tell the user |
| 400 | `OPERATION_NOT_FOUND` | Get the list again from the same file and check the line numbers |
| 413 | `OUTPUT_TOO_LARGE` | Choose fewer operations |
| 413 | `PAYLOAD_TOO_LARGE`, or not JSON | The file is too large: see Limits |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user.

## Limits

- 4,000,000 characters in `spec`, and 4.49 MB for the whole request body. A JSON file with many spaces gets smaller with `jq -c .`.
- 50 operations in one slice. 4,400,000 bytes in one response.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The full OpenAPI file is sent to the server. It is not stored or logged. Nothing in it is downloaded.
- If the file looks confidential (for example, an internal API, private host names or keys in examples), explain this and ask the user first. Send nothing before they agree.

## Example

A body for `/slice`. For `/list`, send only `spec`.

```json
{
  "spec": "openapi: 3.0.3\ninfo:\n  title: Pets\n  version: '1'\npaths:\n  /pets/{id}:\n    get:\n      operationId: getPet\n      responses:\n        '200':\n          description: One pet\n",
  "operations": [{ "operationId": "getPet" }],
  "output": "yaml"
}
```
