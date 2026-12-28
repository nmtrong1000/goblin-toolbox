# Validator

Belongs to the **Developer Tools** vault. The tool only checks documents; it does not fix or format them.

## Functional requirements

- **Two kinds of check:**
  - `json-schema`: a JSON document against a JSON Schema, draft 2020-12 (default) or draft 07, chosen by `$schema`. Other drafts are rejected.
  - `openapi`: a JSON or YAML document against the official OpenAPI 3.0 or 3.1 schema. Each `$ref` that starts with `#/` must point to a part that exists; a `$ref` to another file or URL is not checked. A text that starts with `{` is read as JSON, any other text as YAML.
- **Result:** `valid`, `errorCount` and `errors`. A wrong document is a normal result, not an API error. `errors` has at most 50 items in a stable order; `errorCount` is the full number.
- **Each error** has `path` (a JSON Pointer; empty for the whole document; cut after 2,000 characters), `rule` (the JSON Schema keyword, or `parse`, `$ref`) and `message`. A `parse` error also has `line`.
- **Messages** name the rule and what was expected. They never contain a value from the document. The text of a failed `anyOf` or `oneOf` can contain the name of a property, as `path` does.
- **One mistake, one error:** a failed `anyOf` or `oneOf` is one error that lists the options. The `path` of a property that is not allowed is the property itself.
- **`format`** (`email`, `date`, `uri`, …) is checked.
- **Wrong schema:** `INVALID_SCHEMA`, with the place in the schema. This includes a `$ref` that cannot be resolved; schemas are never loaded from a URL.
- **A check that cannot finish** is `CHECK_FAILED`, never `valid: true`: it runs longer than 10 seconds or needs more than 640 MB of memory (API only), the input is nested too deeply, or there are too many errors to count. The API can count about 30,000 or more. The browser can count fewer, about 10,000 for some OpenAPI errors.
- **UI:** choose the kind, paste or drop the document and the schema, press **Check**. The tool opens with an example that has mistakes, one for each kind. Changing the kind keeps a document that the user has edited. Selecting an error moves the editor to its place. An edit clears the old result.
- **API:** `POST /api/tools/validator`. No authentication; the shared rate limit applies.

## Non-functional requirements

- **Limits, the same in the UI and API:** `document` at most 2,000,000 characters, `schema` at most 500,000. The API also has the shared body limit of 4.49 MB, which a long text with many non-English characters can reach first.
- **Privacy:** the UI checks in the browser and sends nothing. The API stores nothing and logs only metadata (kind, sizes, error count, duration, status).
- **Safety:** the caller's schema is never turned into code, opens no network connection and cannot change a later check. Each check runs in its own worker thread. A check that is too slow or needs too much memory is stopped, and other requests go on.

## Known limits

- The check in the browser has no time or memory limit. A very slow pattern blocks only the user's own tab.
- One API instance runs at most 2 checks at the same time. At most 8 more wait, up to about 50 seconds when all are slow. Any further request gets `503` `BUSY`.
- JSON with a repeated property name is accepted and the last value counts. In YAML a repeated name is a `parse` error.
- A property that is not allowed by `unevaluatedProperties` can stay hidden while the same object has another error behind `allOf`, `$ref` or `if`. It shows after that error is fixed.
- An OpenAPI 3.1 document that sets `jsonSchemaDialect` to another dialect gets no check inside its schema objects.
- YAML merge keys (`<<`) are not applied, as in YAML 1.2.

## Operations

How to deploy, set variables and read logs is in [docs/DEPLOY_RUNBOOK.md](../../docs/DEPLOY_RUNBOOK.md). This tool adds:

- Function settings: default `maxDuration`; no bundled files.
- Environment variables: none.
- Cron jobs: none.

## Design

Libraries are in [docs/TECH_STACK.md](docs/TECH_STACK.md).

| Topic | Choice |
|---|---|
| Engine | `@cfworker/json-schema` (MIT). It reads the schema step by step. ajv was not used: it turns the caller's schema into code. `@hyperjump/json-schema` was not used: it downloads remote `$ref`s, and one request can change its registry for later requests. |
| Official schemas | Copies in `shared/src/metaSchemas/`, with their source URLs. To update one, download the new version and run the tests. |
| Parsers | `JSON.parse`, `jsonc-parser` for places in a JSON text, `yaml` for YAML |
| Time and memory limit | `node:worker_threads`, one worker for each check. `node:vm` was not used: its timeout stops a slow pattern, but a request of 540 KB could still use all memory and end the process. The service file is also the worker file, because Vercel deploys only imported files. |
| Messages | `shared/src/rules.ts` (English, used by the API) and `ui/src/i18n/rulesVi.ts` |

The API contract is [docs/openapi.yaml](docs/openapi.yaml); the guide for AI agents is [docs/AGENT_GUIDE.md](docs/AGENT_GUIDE.md).
