# Tech stack: OpenAPI Slicer

Libraries this tool adds on top of the shared stack in [docs/design/TECH_STACK.md](../../../docs/design/TECH_STACK.md).

| Area | Choice |
|---|---|
| YAML | `js-yaml` 5 (MIT), in `shared/`. It reads a 3.7 MB file in about 50 ms, 5 times faster than `yaml` 2.9, so the UI needs no Web Worker. It puts quotes around text such as `no` and `2020-01-01`, so YAML 1.1 readers do not change its type |
| Validation | Zod (shared stack), schemas in `shared/` |
| Editor and preview | ui-kit `CodeEditor` and `CodeViewer` (CodeMirror 6, a shared Module Federation singleton, [ADR 0004](../../../docs/design/decisions/0004_SHARED_CODEMIRROR.md)) with `@codemirror/lang-json` and `@codemirror/lang-yaml` |
| UI icons | `lucide-react`, bundled by the UI remote |
| Check of slices in tests | `@redocly/cli` from the pnpm catalog, `redocly lint --extends=spec` |
