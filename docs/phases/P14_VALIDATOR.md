# Phase 14: Build tool Validator

**Goal:** Add the tool **Validator** to the **Developer Tools** vault. A user or an AI agent sends a JSON document with a JSON Schema, or an OpenAPI file, and gets the same short list of errors every time, with the place of each error. The check runs in the browser for the UI and behind the tool's API for agents.

**Complexity:** large. New tool (UI, API, shared engine, agent guide), three new dependencies in `shared/`, and `CodeEditor` moved into `@goblin/ui-kit` (touches Markdown to PDF). No Host code change.

## Requirements

- **Two kinds:** `json-schema` checks JSON against a schema, draft 2020-12 or 07. `openapi` checks a JSON or YAML document against the official OpenAPI 3.0 or 3.1 schema, and that each local `$ref` points to something that exists.
- **Limits:** `document` has at most 2,000,000 characters, `schema` at most 500,000.
- **Result:** `200` with `valid`, `errorCount` and `errors`, also for a wrong document. Each error has `path`, `rule` and `message`. At most 50 errors are listed, in a stable order; `errorCount` is the full number.
- **Messages:** they name the rule and what was expected, never a value from the document.
- **Parse errors:** `200` with one error, `rule: "parse"` and the line number. A wrong schema gives `400` `INVALID_SCHEMA`.
- **A check that cannot finish** gives `422` `CHECK_FAILED`, never `valid: true`: over 10 seconds, nested too deeply, or too many errors to count.
- **UI:** choose the kind, paste or drop the document and the schema, see the errors; selecting one moves the editor to its place. Nothing is sent to the server.
- **Privacy:** the API stores nothing and logs only metadata.
- **Out of scope:** Markdown lint, style rules for OpenAPI, schemas loaded from a URL, fixing the document, XML and YAML schema checks.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| V1 | Create the tool, add it to the vault, add the official schemas | — | [x] |
| V2 | Check engine in `shared/` | V1 | [x] |
| V3 | `CodeEditor` in ui-kit, used by Markdown to PDF | — | [x] |
| V4 | API, `openapi.yaml`, agent guide | V2 | [x] |
| V5 | UI in `en` and `vi` | V2, V3 | [x] |
| V6 | README, conventions | V2–V5 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- Lists of 49, 50, 51 and 120 errors; the same list on a second run.
- A 3.0 document without `responses` is wrong, the same document as 3.1 is right; a broken `$ref` is wrong; the `openapi.yaml` files in this repo are right.
- A document of 2,000,000 characters is checked, one of 2,000,001 is rejected.
- A slow pattern is stopped, and the API answers the next request.
- No log line contains text from the document or the schema.
- With Haiku on the local stack: write a config for a schema with 2 hidden traps, 3 runs with the tool and 3 without.
- After the deployment: the same slow pattern on Vercel, because the check runs in a worker thread with limits.

## Decisions

- Engine (PLANNING): `@cfworker/json-schema`. ajv turns the caller's schema into code and runs it in a function that can read environment variables. `@hyperjump/json-schema` downloads remote `$ref`s and lets one request change a registry that all later requests use.
- OpenAPI 3.1 (PLANNING, user): `responses` is required in 3.0 and optional in 3.1. The tool follows the standard.
- Broken `$ref` (PLANNING, user): the official schemas do not find it, so the tool checks it itself.
- Number of errors (IMPLEMENTATION, user): the library stops at about 30,000 errors when they are deep in the document. The limit in the requirements is set to that number instead of patching the library.
- Worker thread (REVIEW): the plan used `node:vm` for the time limit. The review found that a request of 540 KB could use all memory and end the process. Each check now runs in its own worker thread with a limit of 10 seconds and 640 MB, at most 2 at the same time. At most 8 more wait; any further request gets `503` `BUSY`.
- ui-kit (PLANNING, user): yes, the editor moves to `packages/ui-kit` as `CodeEditor`, and both tools use it.
- `EditorPane` (HUMAN REVIEW, user): the editor with title, character count and file drop stays in Validator for now, because no other tool uses it.
- Examples (after the deployment, user): the editors were empty, and it was not clear what a schema is. They now open with an example that has mistakes. Each kind has its own; a document that the user has edited stays when the kind changes.

## Verification

### Haiku runs on the local stack (2026-12-27)

Task: write a deployment config for a given schema with two traps (a summary of 70 to 80 characters; replicas in production must be a multiple of 3). ajv checked all files again.

| | With the tool (3 runs) | Without the tool (3 runs) |
|---|---|---|
| Valid file | 3 of 3 | 3 of 3 |
| Installed packages | none | `ajv` and `ajv-formats` (1 run), `jsonschema` (2 runs) |
| Time | 12 to 18 s, average 15 s | 21 to 24 s, average 22 s |
| Tokens | about 68,200 | about 66,500 |

- The tool saves time and an install. It did not make the result better here: the traps were too easy, and each file was right at the first check.
- One more run: fix an OpenAPI 3.0 file with 4 mistakes. The first check listed all 4, the second check gave 0 errors. Nothing was installed.
- Finding: for a path parameter without `required: true`, the official 3.0 schema gives a `oneOf` error with four options. The agent fixed it, but said that the message is hard to read.

### Production (2026-12-28)

[PR #11](https://github.com/nmtrong1000/goblin-toolbox/pull/11) was merged as `ad1601f`, the examples ([PR #13](https://github.com/nmtrong1000/goblin-toolbox/pull/13)) as `29dc6ef`.

- **Time limit on Vercel:** on the preview deployment and on production, the slow pattern got `422` `CHECK_FAILED` after 10 seconds. On the preview, the next request got `200` in 0.4 seconds.
- **Memory limit on Vercel (preview):** the two requests of the tests that need too much memory got `422` `CHECK_FAILED` after 2.8 and 6.8 seconds. The next request got `200` each time.
- **API:** a wrong JSON document gave its 2 errors, and Mock Data's `openapi.yaml` was valid.
- **UI:** in Chrome, the JSON Schema example gave 3 errors and the OpenAPI example gave 2. The Markdown to PDF editor, now `CodeEditor`, accepted text.
- **Finding, not changed (user):** a schema without any known keyword accepts every document, as the standard says. When the two editors are mixed up, the tool can say "valid".
