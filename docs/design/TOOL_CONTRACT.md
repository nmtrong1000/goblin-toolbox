# Tool contract

What every tool must provide so the Host can show it and Vercel can run it. The architecture is in [HLD.html](./HLD.html), the folder layout in [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md). A tool that meets this contract is added without changing Host code.

## Identity

- `slug`: lowercase kebab-case, unique, never changed after release, e.g. `markdown-to-pdf`. It is the package name suffix (`@goblin/tool-<slug>`), the i18n namespace and the path segment in every URL below.
- One tool = one folder `tools/<slug>/` = one UI remote + one API service. The UI and API of a tool always change together.

## Manifest

`tools/<slug>/manifest.json`, read by the Host's catalog build:

```json
{
  "slug": "<slug>",
  "name": { "en": "…", "vi": "…" },
  "description": { "en": "…", "vi": "…" },
  "keywords": ["…"],
  "remote": "/remotes/<slug>/remoteEntry.js",
  "icon": "/remotes/<slug>/icon.svg"
}
```

- Every user-facing field has both `en` and `vi`.
- `slug` is `name.en` in lower case with `-` for spaces. The shared skill tells an agent to build a guide's URL this way, and the Host's tests check it.
- `icon` is optional: the URL of a square SVG served by the tool's UI remote (put it in `ui/public/icon.svg`), drawn as a line icon on a 24 × 24 view box. Only its shape is used: the Host paints it in its own color through a CSS mask, so the SVG's colors do not matter. It must start with `/remotes/<slug>/` and end in `.svg`; the catalog build fails otherwise. Without it, or when it fails to load, the Host shows its default tool icon.
- The manifest does not say which vault the tool is in. Vault membership belongs to the Host (`host/catalog.config.json`).

## UI remote

| Rule | Value |
|---|---|
| Build | Static Vite build with Module Federation, served at `/remotes/<slug>/` (`base` set to that path) |
| Exposes | Exactly one module, `./Tool`: a React component with no required props |
| Code layout | `src/` follows [UI_CONVENTIONS.md](../conventions/UI_CONVENTIONS.md): `Tool.tsx` only wires i18n and styles and renders `pages/ToolPage.tsx` |
| Federation name | The slug with `-` replaced by `_` (`federationName()` in `@goblin/ui-kit/federation`) |
| Shared singletons | `sharedSingletons` from `@goblin/ui-kit/federation`: `react`, `react-dom`, `react-router-dom`, `i18next`, `react-i18next`, all from the Host; versions come from the workspace catalog. A tool that uses CodeMirror also passes `codeMirrorSingletons`, lists every package in it as a direct dependency, and puts packages that import them (`codemirror`, `@codemirror/lang-*`) in `optimizeDeps.exclude` ([ADR 0004](./decisions/0004_SHARED_CODEMIRROR.md)) |
| Routing | Renders inside the Host's `/tools/<slug>` page; may use nested routes under it, never routes outside it |
| i18n | Adds its strings to the shared i18next instance under the namespace `<slug>`, in `en` and `vi`; no hard-coded UI text |
| Styles | Uses `@goblin/ui-kit` tokens; every class is scoped (CSS modules or a `<slug>-` prefix; `common-` belongs to `@goblin/ui-kit`, so no tool slug is `common`); no global selectors on `html`, `body` or bare elements |

## API service

The API service, how the UI calls it and its `openapi.yaml` follow [API_CONVENTIONS.md](../conventions/API_CONVENTIONS.md).

## Agent guide

`tools/<slug>/docs/AGENT_GUIDE.md` tells AI agents how to call the tool's API. A tool without a guide works on the web but is not offered to agents.

| Rule | Value |
|---|---|
| Language and size | English, at most 4,000 bytes |
| Content | Only what the agent cannot know or guess: the URL, the fields, the exact command, what the tool does not support and what to check. No text about common knowledge. A rule that is not obvious has a short reason |
| First paragraph | Between the title and `## When to use`: exactly one paragraph, at most 400 bytes. It is the tool's line in `/llms.txt`: what goes in, what comes out and when to use the tool. No words about the website UI |
| Shared rules | The `429` rule, the rate limit, "site cannot be reached" and "do not print a whole document" are written only in `/llms.txt`. A guide does not repeat them. The skill repeats one: "site cannot be reached", because an agent cannot read `/llms.txt` in that case |
| Sections | Level-2 headings, exactly these, in this order: When to use, Request, Run, Check the result, Errors, Limits, Privacy, Example |
| Request | The URL, every required field with its values and defaults, and a link to `/contracts/<slug>.yaml` |
| Run | Two parts. First, the one-line command with the skill's script: `sh goblin.sh <tool path> <output file> …`. Then a short `curl` command for an agent without the skill. Both save the response to a file; a small JSON answer, as in Validator, may be printed instead |
| Errors | Every status and `code` with what to do. The `429` `RATE_LIMITED` row stays as `pnpm new-tool` writes it: it points to the rules in `/llms.txt`. The section must have this row |
| Privacy | What is sent to the server, where the result is stored and for how long. The agent asks before it sends a confidential document |
| Example | One complete request that the API accepts: a ` ```json ` block with the body, or, when the body is a file, a ` ```sh ` block with the command that sends it |
| Published at | `/agents/<slug>.md`, and listed in `/llms.txt` when the tool is in a vault |

`pnpm new-tool` creates the guide with `[TODO]` placeholders. For a tool in a vault, the Host's tests and build check the size, the sections, that the text before `## When to use` is one paragraph of at most 400 bytes, that the Errors section has the `RATE_LIMITED` row that points to `/llms.txt`, that no placeholder is left and that the guide has no `Retry-After` or `retryAfterSeconds` (`host/src/catalog/agentGuideRules.ts`). The guide also needs `tools/<slug>/api/tests/agentGuide.test.ts`, which sends the example (or runs its command) against the tool's API; the Host's tests fail without it. The Host's tests also check that no guide or skill repeats the `429` rule, that the first paragraph has no words about the website UI, and that `openapi.yaml` describes `RATE_LIMITED` for every `POST`. `host/tests/skillScript.test.ts` runs the script command and the `curl` command of every guide that has no placeholder left, so a new tool adds its test data to `guideCases` in that file. The other rules are checked in review. The shared skill, `skills/goblin-toolbox/SKILL.md`, reads the live files, so a new tool does not change it.

## Shared code

- `tools/<slug>/shared/` exists only to share code between the tool's UI and API. What goes in is the tool's choice; code used by one side only stays in that side.
- A tool never imports another tool. Code needed by more than one tool moves to `packages/`.

## Docs and tests

| Item | Where |
|---|---|
| Requirements, tool NFRs, env vars, function settings | `tools/<slug>/README.md` |
| Design, decisions, spikes | `tools/<slug>/docs/` |
| API description | `tools/<slug>/docs/openapi.yaml` |
| Agent guide and the test of its example | `tools/<slug>/docs/AGENT_GUIDE.md`, `api/tests/agentGuide.test.ts` |
| Unit and API tests | `tests/*.test.ts` in `ui/`, `api/` and `shared/`, run by `pnpm test` (Vitest) |
| i18n key parity between `en` and `vi` | `ui/tests/i18n.test.ts` |
| UI flow test | `ui/tests/*.e2e.ts`, run by `pnpm test:ui` (Playwright) with the Host, the remote and the API running together |
