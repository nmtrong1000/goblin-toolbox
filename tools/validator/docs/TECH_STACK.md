# Tech stack: Validator

Libraries this tool adds on top of the shared stack in [docs/design/TECH_STACK.md](../../../docs/design/TECH_STACK.md).

| Area | Choice |
|---|---|
| Schema check | `@cfworker/json-schema` (MIT), in `shared/`, used by the UI and the API |
| JSON | `JSON.parse` for the value; `jsonc-parser` (MIT) for the line of an error and for places in the text |
| YAML | `yaml` (ISC), YAML 1.2 |
| Official schemas | Copies of JSON Schema draft 07 and 2020-12, OpenAPI 3.0 and 3.1, in `shared/src/metaSchemas/` |
| Validation of requests | Zod (shared stack), schemas in `shared/` |
| Editor | ui-kit `CodeEditor` (CodeMirror 6, a shared Module Federation singleton, [ADR 0004](../../../docs/design/decisions/0004_SHARED_CODEMIRROR.md)) with `codemirror`, `@codemirror/lang-json`, `@codemirror/lang-yaml` |
| Limits of a check | `node:worker_threads` with `resourceLimits` |
| UI icons | `lucide-react`, bundled by the UI remote |
