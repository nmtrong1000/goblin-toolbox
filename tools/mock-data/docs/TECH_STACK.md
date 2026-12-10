# Tech stack: Mock Data

Libraries this tool adds on top of the shared stack in [docs/design/TECH_STACK.md](../../../docs/design/TECH_STACK.md).

| Area | Choice |
|---|---|
| Fake values | `@faker-js/faker` (MIT), locales `en` and `vi`, seeded per request |
| CSV zip | `fflate` (MIT), `zipSync` in `shared/`, used by the UI download and the API |
| Validation | Zod (shared stack), schemas in `shared/` |
| Preview | ui-kit `CodeViewer` (CodeMirror 6, a shared Module Federation singleton, [ADR 0004](../../../docs/design/decisions/0004_SHARED_CODEMIRROR.md)) with `@codemirror/lang-json`, `@codemirror/lang-xml`, `@codemirror/lang-sql` |
| UI icons | `lucide-react`, bundled by the UI remote |
| SQL check | MySQL 8, PostgreSQL 16 and SQL Server 2022 in Docker, run by hand in TESTING; not part of CI |
