---
id: adr-0004
status: accepted
date: 2026-12-10
---

# ADR 0004: CodeMirror as a shared Module Federation singleton

## Context

Markdown to PDF uses CodeMirror 6 for its editor, and Mock Data uses it for its output preview; later tools that show or edit code will use it too, at the same version. Each remote bundles its own dependencies, so without sharing every tool downloads its own copy (about 100 KB gzip for the core). CodeMirror also breaks when two copies of `@codemirror/state` or `@lezer/common` meet in one editor.

A spike in Phase 10 showed with `@module-federation/vite` 1.25.0:

- A remote can provide shared packages itself; the Host does not need them.
- Transitive imports (e.g. `@codemirror/lang-markdown` importing `@codemirror/state`) resolve to the shared copy.
- A package listed as shared but not a direct dependency of the remote is not shared: the remote bundles its own copy, which leads to two `@lezer/common` instances.

## Decision

- `@goblin/ui-kit/federation` exports `codeMirrorSingletons` next to `sharedSingletons`: `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `@codemirror/commands`, `@codemirror/search`, `@codemirror/autocomplete`, `@codemirror/lint`, `@lezer/common`, `@lezer/highlight`, `@lezer/lr`, each `singleton: true` with `requiredVersion` from the pnpm catalog.
- A tool that uses CodeMirror passes `{ ...sharedSingletons, ...codeMirrorSingletons }` and lists **every** package in `codeMirrorSingletons` as a direct dependency with `catalog:`. Tools that do not use CodeMirror, and the Host, keep `sharedSingletons` only.
- Language packages (`@codemirror/lang-*`, `@lezer/<language>`) are not shared; each tool bundles the ones it uses.
- Every non-shared package that imports a shared CodeMirror package (`codemirror`, `@codemirror/lang-*`) goes in the tool's `optimizeDeps.exclude`. The dev server otherwise pre-bundles it, and the pre-bundle runs before the shared modules are ready: the tool fails to load with errors such as "history is not a function" or "completeFromList is not a function". Production builds are not affected.
- The CodeMirror theme, a read-only `CodeViewer` and an editable `CodeEditor` live in `@goblin/ui-kit`, which lists the core packages as peer dependencies. `CodeEditor` adds `basicSetup` from `codemirror` itself, so `codemirror` is a dependency of `@goblin/ui-kit` only; a tool that uses `CodeEditor` still lists it in `optimizeDeps.exclude`.

## Alternatives

- **No sharing:** simplest, but each tool downloads CodeMirror again and the theme is copied.
- **Host provides CodeMirror:** the Host would depend on a library it never uses, and every Host build would carry CodeMirror chunks.
- **Share through `sharedSingletons` for everyone:** tools without CodeMirror would have to install it, or rely on pnpm hoisting, which the spike showed works only by accident.

## Consequences

- One CodeMirror download per visit, whichever CodeMirror tool loads first provides it.
- Upgrading CodeMirror is one catalog change that moves every tool together.
- A tool that forgets a direct dependency silently bundles its own copy; REVIEW checks the dependency list against `codeMirrorSingletons`, and TESTING checks the Network tab when a CodeMirror tool is added.
