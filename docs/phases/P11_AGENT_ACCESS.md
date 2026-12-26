# Phase 11: Agent access

**Goal:** AI agents (Claude Code, Codex, Cursor) can find and call the Goblin Toolbox tools through one shared standard. Markdown to PDF is the first tool on it. Adding a tool later means writing one guide and one test, with no change to shared code. Background and trial results: [issue #3](https://github.com/nmtrong1000/goblin-toolbox/issues/3).

**Complexity:** medium. Touches the Host build, `packages/server-kit`, the error messages of both tool APIs, `scripts/newTool.mjs` and `vercel.json`. No UI change, no new dependency.

## Requirements

- **Agent guide:** each tool can have `tools/<slug>/docs/AGENT_GUIDE.md`, in English, at most 6,000 bytes, with the sections When to use, Request, Run, Check the result, Errors, Limits, Privacy, Example, in this order.
- **Published files:** the Host build publishes `/llms.txt` (tools that are in a vault and have a guide), `/agents/<slug>.md` and `/contracts/<slug>.yaml`.
- **Finding the index:** every Host page has a `describedby` link and a `<noscript>` text that point to `/llms.txt`. A request for `/`, `/vaults/*` or `/tools/*` with `text/markdown` in `Accept` gets a temporary redirect to `/llms.txt`. Browsers and `Accept: */*` still get the page.
- **One skill:** `skills/goblin-toolbox/SKILL.md` holds only the shared rules and reads the live index and guide. Claude Code installs it as a plugin; Codex and Cursor with `npx skills add`.
- **API errors:** when a request body fails validation, `message` names the first wrong field and the rule. It never repeats a value or an unknown field name. `code` and status do not change.
- **Safe use:** the agent saves results to a file, asks before it sends a confidential document, and stops with a clear message when the site cannot be reached.
- **New tools:** `pnpm new-tool` creates the guide with placeholders and its test. A guide with placeholders fails the check once the tool is in a vault.
- **Out of scope:** the Mock Data guide (next), MCP server, CLI, WebMCP, `/.well-known/agent-skills`, `/.well-known/api-catalog`, and the bug where text copied from the PDF has wrong Vietnamese words.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| A0 | Test a redirect that depends on `Accept` on Vercel Services | — | [x] |
| A1 | API messages that name the wrong field, shared in server-kit | — | [x] |
| A2 | Guide rules, `/llms.txt`, `/agents/*.md`, `/contracts/*.yaml` | — | [x] |
| A3 | `describedby` link, `<noscript>` text, redirects | A0 | [x] |
| A4 | Markdown to PDF guide and its test | A2 | [x] |
| A5 | Skill, plugin marketplace, install steps in the README | A2 | [x] |
| A6 | `pnpm new-tool` creates the guide and its test | A2, A4 | [x] |
| A8 | Fix: `$` in code blocks and inline code was changed in the PDF | — | [x] |
| A7 | Design docs, conventions, runbook | A1–A6 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- A guide with a missing section, a wrong order, a placeholder or 6,001 bytes fails; 6,000 bytes passes.
- The guide's example request gets `200` from the API; the same request with `pageSize: "A9"` gets `400`.
- A new tool in a vault fails the check until its guide is filled in.
- Before the merge, with Haiku on the local stack: a confidential document is not sent before the user agrees; with the site blocked, the agent stops and creates no PDF.
- After the merge, on production: the redirect for three `Accept` values; Haiku with only the URL, 3 of 3 runs; Claude Code with the skill, 3 runs; Codex and Cursor, 1 run each.

## Verification

Checked on production on 2026-12-26, after [PR #5](https://github.com/nmtrong1000/goblin-toolbox/pull/5) was merged as `706e2d4`. CI passed on the last commit of the PR: 187 unit and API tests, 30 Playwright tests and the build.

- **Published files:** `/llms.txt`, `/agents/markdown-to-pdf.md` and both `/contracts/*.yaml` return `200`. The live guide is the same as the file on `main`.
- **Redirect (T11):** on `/`, `/vaults`, `/vaults/document-tools` and `/tools/markdown-to-pdf`, `Accept: text/markdown, text/html, */*` gets `307` to `/llms.txt`. A browser `Accept` and `*/*` get `200`.
- **API errors:** `pageSize: "A9"` gets `400` with `options.pageSize` and the allowed values in `message`.
- **Only the URL (T8):** Claude Code with Haiku made a correct PDF in 3 of 3 runs.
- **With the skill (T9):** the plugin and the skill install from GitHub. Claude Code with Haiku and Codex 0.179.0 each made a correct PDF.
- **Codex network settings:** with the README settings, the site is reachable and `example.com` is blocked (`403` from the proxy). Without network access, Codex stopped, told the user and sent nothing.
- **Confidential document (T7):** Claude Code with the plugin asked first and sent nothing.
- **Code in Markdown:** `kill $$` and code nested in other masked code come back unchanged from `/preview`.
- **Not checked:** Cursor, because it was not available on the test machine.

## Decisions

- Order (PLANNING): Markdown to PDF first, because the trials show the most benefit there.
- Redirect test (PLANNING): preview deployments need a login to the owner's Vercel team, so the redirect was measured on a temporary project with the same `services` layout. All four paths answered `307` for `text/markdown, text/html, */*` and `200` for a browser's `Accept` and `*/*`. The project was deleted after the test.
- Live guide (PLANNING): the skill reads the guide from the site instead of keeping a copy, so users never have an old copy.
- Agent runs on production (PLANNING): the local API returns the PDF file instead of a link, so runs that check the full flow happen after the merge and are recorded under `## Verification`.
- Two hosts (IMPLEMENTATION): PDFs are downloaded from Vercel Blob, so agents with a network allow list need `*.public.blob.vercel-storage.com` as well as the site.
- Limits on the live guide (REVIEW): the skill tells the agent to stop when a guide asks for anything other than calling its API, because the guide is read from the site at each use.
- Redirect check (REVIEW): `vercel dev` ignores `redirects`, so no automated test covers them; the runbook has the command to check them after a deployment.
- Older bug fixed here (HUMAN REVIEW): the image step put masked code back with a plain replacement string, so `$$`, `$&` and `$'` in code were changed in the preview and the PDF. The user asked to fix it in this phase, because the guide offers the tool for documents with code.
- Deferred (HUMAN REVIEW): the limit of 10 Mermaid diagrams is not enforced, because diagrams are counted after code blocks are masked. Older than this phase; moves to a later one.
- Older bug fixed here (PR review): code inside other masked code, for example a fence directly below an indented line, was replaced by an internal token. Code is now restored newest first.
- Failed download (PR review): the PDF is already on a public link when the download fails, so the Run command prints the API response with the link and still deletes its temporary files.
