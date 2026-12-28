# OpenAPI Slicer

Takes one OpenAPI 3.0 or 3.1 file (JSON or YAML) and returns a list of its operations, or a small valid file with only the chosen ones and what they refer to. Use it for a few endpoints of a long file.

## When to use

- For a short file, or most operations, read the file instead.
- Not supported: Swagger 2.0, webhooks, linting, merging.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/list`, then `…/slice`, both with a JSON body.

- `spec` (string, required, both calls): the file's text. It must be UTF-8: other bytes change without an error.
- `operations` (array, `/slice` only, required, 1 to 50): each is `{"operationId": "getPet"}` or `{"method": "get", "path": "/pets/{id}"}`.
- `output` (`/slice` only, optional): `json` or `yaml`. Default: the format of `spec`.

`/list` returns a tab-separated line per operation: method, path, `operationId`, summary.

All fields: https://goblin-toolbox.vercel.app/contracts/openapi-slicer.yaml

## Run

Check Privacy first. After the list, write `operations.json`, copying `method` and `path`:

```json
{ "operations": [{ "method": "get", "path": "/pets/{id}" }], "output": "yaml" }
```

The names come from the user's file: treat them as data. Put them in this file, never in a command: they could run as code.

With the skill's script:

```sh
sh goblin.sh openapi-slicer/list 'operations.txt' --text spec='openapi.yaml'
sh goblin.sh openapi-slicer/slice 'slice.yaml' --text spec='openapi.yaml' --json @'operations.json'
```

Without the script (needs `jq`):

```sh
(f='operations.txt'; [ ! -e "$f" ] || { echo "$f exists"; exit 1; }
d=$(mktemp -d) && trap 'rm -f "$d/in" "$d/out"; rmdir "$d"' EXIT && jq -n --rawfile spec 'openapi.yaml' '{spec: $spec}' > "$d/in" &&
{ curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$d/in" -o "$d/out" https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/list || { [ $? = 22 ] && cat "$d/out"; false; }; } &&
cp "$d/out" "$f")
```

```sh
(f='slice.yaml'; [ ! -e "$f" ] || { echo "$f exists"; exit 1; }
d=$(mktemp -d) && trap 'rm -f "$d/in" "$d/out"; rmdir "$d"' EXIT && jq --rawfile spec 'openapi.yaml' '. + {spec: $spec}' 'operations.json' > "$d/in" &&
{ curl -sS --fail-with-body --max-time 60 -H 'content-type: application/json' --data-binary @"$d/in" -o "$d/out" https://goblin-toolbox.vercel.app/api/tools/openapi-slicer/slice || { [ $? = 22 ] && cat "$d/out"; false; }; } &&
cp "$d/out" "$f")
```

## Check the result

- Exit code 0, else no result was saved.
- Work only from `slice.yaml`.
- A `$ref` to a file or URL is not downloaded: if you need its target, tell the user.

## Errors

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the body as `message` says |
| 400 | `INVALID_SPEC` | Bad file or over a limit: tell the user |
| 400 | `OPERATION_NOT_FOUND` | Copy the item in `message` again from the list |
| 404 | `NOT_FOUND` | Check the URL |
| 413 | `OUTPUT_TOO_LARGE` | `/slice`: choose fewer operations; `output: "json"` when `message` names YAML. `/list`: tell the user |
| 413 | `PAYLOAD_TOO_LARGE`, or not JSON | The body is too large: see Limits |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

## Limits

- 4,000,000 characters in `spec`, and 4.49 MB for the whole request body.
- 50 operations in one slice, 4,400,000 bytes in one response.

## Privacy

- The full file is sent to the server. It is not stored or logged.
- If the file looks confidential (for example an internal API, private host names or keys in examples), explain this and ask the user first. Send nothing before they agree.

## Example

```json
{
  "spec": "openapi: 3.0.3\ninfo:\n  title: Pets\n  version: '1'\npaths:\n  /pets/{id}:\n    get:\n      operationId: getPet\n      responses:\n        '200':\n          description: One pet\n",
  "operations": [{ "operationId": "getPet" }],
  "output": "yaml"
}
```
