# API conventions

Rules for every tool's API service and for the code that calls it.

## Service

| Rule | Value |
|---|---|
| Runtime | One Express app in one Vercel Function, built with `createApp()` from `@goblin/server-kit`; shared middleware is not rewritten. The service entrypoint is `src/index.ts` (Vercel compiles it; do not ship a prebuilt bundle), and `devCommand` runs `src/devServer.ts` for `vercel dev` |
| Layers | `routes/` → `services/` → `integrations/`. Routes handle HTTP only: validation, calling a service, mapping results and errors. Services hold the business logic and never import Express. Integrations wrap external systems (Blob, browsers, outbound HTTP). A layer only calls the layer below it |
| Function settings | `maxDuration`, bundled files (`includeFiles`), env vars and crons are declared in the tool's service entry in `vercel.json` and in the tool README. Memory is not per service: Hobby runs every function at 2 GB / 1 vCPU, and Pro sets one size for the whole project (spike 0002) |

## Paths and versioning

- Tool API: `/api/tools/<slug>/…`. Scheduled jobs: `/api/cron/<slug>-<job>`.
- Health: every service answers `GET /api/tools/<slug>/health` with `200` and `{ "status": "ok", "service": "<slug>" }` (server-kit).
- **No API versioning.** Paths carry no version segment (no `/v1`), and there is no version header. The UI and API of a tool ship in the same deployment, so they always match. A change that breaks other API clients is recorded in the tool's README and `openapi.yaml` in the same change. The `info.version` in `openapi.yaml` is the document's version, not part of any URL.

## Requests and responses

- HTTPS only.
- JSON in, JSON out, unless the tool's design says otherwise (e.g. a file download or a file as the request body).
- A route that takes a file sets `binaryBodyLimit` (bytes) in `createApp()`. Its handler gets the raw body as a `Buffer` for any `content-type`. A larger `content-length` gets `413` before the body is read; a body without `content-length` is cut off at the limit.
- A `curl` command that sends a file always sets `content-type`. The default of `--data-binary` is `application/x-www-form-urlencoded`, and Vercel answers some files of that type with a plain-text `400` `BAD_REQUEST` before the function runs.
- JSON field names are camelCase, e.g. `expiresAt`.
- Request bodies above 4.49 MB are rejected by server-kit; Vercel itself rejects bodies above ~4.5 MB.
- The API has no i18n: every text it returns is English.

## Validation

- Every request body and query is validated with the tool's Zod schemas before the handler runs. Limits (size, count, time) are enforced.
- The schemas live in `tools/<slug>/shared/`, so the UI and API validate the same way. Types for API data come from them (`z.infer`), never written again by hand.

## Errors

- Body: `{ "code": string, "message": string }`.
- `code` is stable, `UPPER_SNAKE_CASE`, and listed in the tool's `openapi.yaml`. Clients rely on it.
- `message` is English, for developers and AI agents. It never carries request content or internal details.
- When a request body fails validation, `message` names the first wrong field and the rule it breaks, e.g. `The request is invalid. options.pageSize: Invalid option: expected one of "A4"|"A5"|"Letter"|"Legal".` The path of a known field is allowed. The value sent and the name of an unknown field are not; for an unknown field, `message` gives only the parent path. Build it with `invalidRequestMessage()` from `@goblin/server-kit`; for a query string, pass `'query'` as the second argument. A custom message in a Zod schema must not quote the value.
- Two exceptions, because the caller needs the place to fix the schema: Mock Data's `INVALID_SCHEMA` and `UNIQUE_EXHAUSTED` name the table and column that break a rule, and Validator's `INVALID_SCHEMA` names the place in the schema.
- Async errors reach the error handler; no unhandled promise rejections.

Answers from server-kit, the same in every tool:

| Case | Status | `code` |
|---|---|---|
| Unknown route | `404` | `NOT_FOUND` |
| Malformed JSON body | `400` | `INVALID_REQUEST` |
| Body over the server-kit limit, or over the route's `binaryBodyLimit` | `413` | `PAYLOAD_TOO_LARGE` |
| Cron call without the right secret | `401` | `UNAUTHORIZED` |
| Client over the rate limit | `429` | `RATE_LIMITED`; also the header `Retry-After` and the field `retryAfterSeconds`, both the same number of seconds to wait |
| Unexpected failure | `500` | `INTERNAL_ERROR`; details only in logs |

Answers from the platform, without the JSON body; clients must handle them:

| Case | Status |
|---|---|
| Body above ~4.5 MB | `413` |

## Security and rate limit

- Cron routes use `requireCronSecret` from server-kit: `Authorization: Bearer $CRON_SECRET`, otherwise `401`.
- CORS is never opened to `*`. The UI calls its API on the same domain, so no CORS is needed.
- One rate limit per IP address for all tools together, checked by `createApp()` on `/api/tools/<slug>` ([ADR 0005](../design/decisions/0005_RATE_LIMIT_IN_FUNCTION.md)). A tool has no limit of its own and adds no code for it. Health and cron routes are not counted. The rule is in [DEPLOY_RUNBOOK.md](../DEPLOY_RUNBOOK.md).
- Outbound requests have timeouts and size limits; user-provided URLs go through the SSRF guard.

## Logging

- One structured JSON line per request from server-kit: `requestId`, `method`, `path`, `status`, `durationMs`.
- Each response carries the request ID in the `x-request-id` header.
- Request and response bodies and user content are never logged.

## Clients (tool UI)

- A tool UI calls only its own `/api/tools/<slug>/…`, with relative URLs; never a hard-coded absolute URL.
- The UI's `api/` layer turns failures into error `code`s ([UI_CONVENTIONS.md](./UI_CONVENTIONS.md)).
- The UI shows API errors by `code`, translated in the tool's own i18n namespace. `429` and network failures use the Host's shared messages.

## Contract and tests

- Each tool describes its API, including every error `code`, in `tools/<slug>/docs/openapi.yaml`. It always matches the code and is updated in the same change. A `maxLength` counts as the code does, in UTF-16 units (JavaScript `length`), so a character outside the Basic Multilingual Plane, such as an emoji, counts as 2.
- `pnpm generate-contracts` renders it to `/contracts/<slug>.html`, e.g. <http://localhost:5173/contracts/markdown-to-pdf.html>; the Host's dev and build scripts run it, and every deployment serves it. The YAML source is served next to it, at `/contracts/<slug>.yaml`.
- API tests live in `tools/<slug>/api/tests/*.test.ts` and cover success, validation errors and each documented error `code`. Services are tested without HTTP.
