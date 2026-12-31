# OpenAPI Slicer

Belongs to the **Developer Tools** vault. The tool cuts a large OpenAPI file down to the operations a person or an AI agent needs. It does not lint or merge documents.

## Functional requirements

- **Input:** one OpenAPI 3.0 or 3.1 document as JSON or YAML text. Anything else, also Swagger 2.0, is `INVALID_SPEC`.
- **List:** one line per operation, in the order of the document. A line has the method, the path, the `operationId` and the summary, with a tab between them. An operation with a summary but no `operationId` has an empty third column; empty columns at the end are left out. Line breaks, tabs and other control characters become a space.
- **Slice:** a document with only the chosen operations, 1 to 50 of them. An operation is chosen by `operationId`, or by method and path. The method can be in upper or lower case.
- **What a slice keeps:**
  - `openapi`, `info`, `servers`, `security` and `jsonSchemaDialect`;
  - the chosen operations and everything else on their path items, for example shared parameters;
  - every component they refer to, also through other components: by `$ref`, `$dynamicRef`, `discriminator.mapping`, or the name of a security scheme;
  - the tags that the chosen operations use.
- **References to a file or a URL** stay as they are. The tool never downloads anything.
- **References into an operation that is not chosen** (`#/paths/…`) are replaced by a copy of their target, so the slice stays valid. The same is true for references into other root fields that a slice leaves out, such as `x-` fields. If such references form a loop, the document is `INVALID_SPEC`.
- **Output format:** `json` (2 spaces) or `yaml`. The default is the format of the input.
- **UI:** the tool opens with a small example document. A document that cannot be read shows what is wrong, with a link to the line of a syntax error. Paste, drop or open a file, filter and select operations, and see the slice with the size before and after in bytes. Copy or download it as `openapi-slice.json` or `openapi-slice.yaml`.
- **API:** `POST /api/tools/openapi-slicer/list` returns the list as plain text. `POST /api/tools/openapi-slicer/slice` returns the document. No authentication; the shared rate limit applies.

## Non-functional requirements

- **Limits, the same in the UI and API:** 4,000,000 characters of input, 50 operations in one slice, 4,400,000 bytes (UTF-8) of output. The output limit keeps API responses under Vercel's 4.5 MB limit and stops YAML aliases that grow without end.
- **Privacy:** the UI works in the browser and sends nothing to the server. The API stores nothing and logs only metadata: sizes, operation counts, duration and outcome.

## Known limits

- The body of an API request can be at most 4.49 MB. JSON text with many quotes, or text that is not ASCII, can reach this before 4,000,000 characters. The API then answers `413 PAYLOAD_TOO_LARGE`.
- An output nested more than 200 levels deep, or a YAML input that deep, is `INVALID_SPEC`. So is a path item that follows more than 10 references, or copies nested more than 50 levels, or a document with more than 10,000 operations. A slice that needs more than 500,000 copies, or whose path items have more than 500,000 fields, is `OUTPUT_TOO_LARGE`.
- One text of several million characters can be written as JSON but not as YAML. The YAML answer is `OUTPUT_TOO_LARGE`.
- When a `$ref` outside `components` is replaced by a copy, the fields next to it go over the fields of the copy. For a 3.1 schema that has the same keyword in both places, this is not exact. The replaced fields still count for the output limit, and the components they use stay in the slice.
- A `$ref` inside example data is treated like any other `$ref`, so it can be replaced by a copy.
- A slice can fail a linter that the input passes in three rare cases: a `discriminator.mapping` value points into an operation that is not chosen; an operation with an `operationId` is copied twice; YAML has `.inf` or `.nan` and the output is JSON, which has only `null` for them.
- Whole numbers over 2^53 lose precision, for example `9223372036854775807`. YAML comments and anchors are not kept.
- `links` to operations that are not chosen stay as they are.
- A discriminator without `mapping` does not add the schemas that extend it. References by `$id` are not followed.
- The UI changes Windows line ends to `\n`, so the size before can be a little smaller than the file on disk.
- Webhooks are not listed and are not in the slice.

## Operations

How to deploy, set variables and read logs is in [docs/DEPLOY_RUNBOOK.md](../../docs/DEPLOY_RUNBOOK.md). This tool adds:

- Function settings: default `maxDuration`; no bundled files.
- Environment variables: none.
- Cron jobs: none.

## Design

| Document | Content |
|---|---|
| [TECH_STACK.md](docs/TECH_STACK.md) | Libraries the tool adds |
| [openapi.yaml](docs/openapi.yaml) | API contract |
| [AGENT_GUIDE.md](docs/AGENT_GUIDE.md) | How AI agents call the API |
