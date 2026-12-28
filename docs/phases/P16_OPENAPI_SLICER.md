# Phase 16: Build tool OpenAPI Slicer

**Goal:** Add the tool **OpenAPI Slicer** to the **Developer Tools** vault. A person or an AI agent gets a short list of all operations in a large OpenAPI file, then a small, valid OpenAPI file with only the chosen operations and everything they refer to. The same engine runs in the browser and behind the tool's API.

**Complexity:** medium. New tool (UI, API, shared engine, agent guide). No change to Host code or to `packages/`.

## Requirements

The requirements, limits and known limits are in [tools/openapi-slicer/README.md](../../tools/openapi-slicer/README.md).

Out of scope: Swagger 2.0, linting the document, choosing by tag, merging several documents.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| S1 | Create the tool, add it to the vault, README | — | [x] |
| S2 | Engine in `shared/`: read, list, slice, limits | S1 | [x] |
| S3 | API `/list` and `/slice`, `openapi.yaml`, agent guide | S2 | [x] |
| S4 | UI: input, operation list, slice, copy and download, `en` and `vi` | S2 | [x] |
| S5 | Design docs | S2–S4 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- A slice has only the chosen operations and what they refer to. When the input passes `redocly lint --extends=spec`, the slice passes too, except in the rare cases under "Known limits" in the tool's README.
- Schemas that refer to themselves or to each other end and are included once.
- References to a file or a URL stay as they are, and the server makes no outbound request.
- YAML aliases that grow without end and very deep JSON end in under 1 second with an error. So do many paths that share one large item, and long chains of copies.
- No text from the request is in an error message or a log line. The API stores nothing.
- The UI sends no request to the API.
- The Host build lists the tool in `/llms.txt` and publishes `/agents/openapi-slicer.md`.
- Before the merge, on the local stack: with a public file of more than 100 operations, Haiku writes a `curl` call for one operation, 3 runs with the skill and 3 runs without. The slice is at most 20% of the file.

## Decisions

- Two endpoints (PLANNING): `/list` returns text and `/slice` returns a document, so each has one clear response type.
- References into an operation that is not chosen (PLANNING): replaced by a copy of the target. A loop of such references is `INVALID_SPEC`.
- `OUTPUT_TOO_LARGE` (PLANNING): the same limit as Mock Data, 4,400,000 bytes, because Vercel stops responses at 4.5 MB.
- `jsonSchemaDialect` (PLANNING): kept in the slice, because 3.1 schemas can have another meaning without it.
- List format (PLANNING): columns separated by a tab.
- UI additions (PLANNING): a filter box above the list and a JSON / YAML switch.
- ui-kit (PLANNING): nothing moves to `packages/ui-kit`; the new UI code stays in the tool.
- Limits on work, not only on size (REVIEW): 10,000 operations in a document, 500,000 copies and 500,000 path item fields. Without them, a small file could block the server for 30 seconds or use all its memory.
- The guide selects operations by line number (REVIEW): names from the file never become part of a shell command.
- Input limit (PLANNING): 4,000,000 characters stay the limit in the UI and API. GitHub's, Stripe's and DigitalOcean's files are larger; Asana's fits.

## Verification

Trial with Haiku (low effort) on the local stack, 2026-12-27. File: Asana's public OpenAPI file, 3,697,956 bytes, 311 operations. Task: write a `curl` call for `createAllocation`. The slice has 24,907 bytes, 0.67% of the file.

| | Correct calls | Average tokens | Average time |
|---|---|---|---|
| With the tool | 3 of 3 | 76,978 | 15.1 s |
| Without the tool | 3 of 3 | 69,680 | 13.6 s |

- The slice is small and correct, but the tool did not make this task faster or cheaper. Without it, Haiku found the operation with `grep`.
- Haiku used the tool only when the task named Goblin Box. In three runs with the skill and a task that did not name it, Haiku did not use the tool.
- The guide has the production address. In the trial, the task told Haiku to use the local address, because the tool is not deployed yet.
- Three runs with the first version of the guide were correct too. The numbers above are for the final guide.

On production (2026-12-28), after [PR #8](https://github.com/nmtrong1000/goblin-toolbox/pull/8) was merged as `25c6606`:

- **Published files:** the tool page, `remoteEntry.js`, `/agents/openapi-slicer.md` and `/contracts/openapi-slicer.yaml` return `200`.
- **API:** the health route returns `200`. `/list` and `/slice` return the right result for the example in the agent guide. On the preview deployment, a body without `spec` got `400 INVALID_REQUEST`.
- **Other tools:** Markdown to PDF and Mock Data still work, and the log had no errors.
- **UI:** the repo owner checked the tool on production and found no problems.
- **Not measured on Vercel:** the time that hostile files take.
