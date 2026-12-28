# Goblin Toolbox

Goblin Toolbox is a web app made of several **vaults**. Each vault groups **tools** on the same topic. Each tool has its own UI for direct use and its own API for other systems to call.

Tools: **Markdown to PDF** and **Document to Markdown** (Document Tools), **Mock Data**, **OpenAPI Slicer**, **Validator**, **Screenshot** and **Image Shrink** (Developer Tools).

## Shared functional requirements

- The home page searches tools; choosing a tool opens the tool's own page.
- A vault page lists the tools in that vault.
- i18n in English and Vietnamese **for the UI only**; more locales can be added later.
- Adding a new tool does not require changing the app shell.

## Documents

| Topic | Where |
|---|---|
| Shared non-functional requirements | [docs/design/NFR.md](docs/design/NFR.md) |
| Phase plans | [P1](docs/phases/P1_DESIGN.md), [P2](docs/phases/P2_SCAFFOLD_AND_DEPLOY.md), [P3](docs/phases/P3_BUILD_MARKDOWN_TO_PDF.md), [P4](docs/phases/P4_DEPLOY_TOOL.md), [P5](docs/phases/P5_FEDERATED_TOOLS.md), [P6](docs/phases/P6_HOST_UI.md), [P7](docs/phases/P7_TOOL_UI.md), [P8](docs/phases/P8_PAGE_OPTIONS.md), [P9](docs/phases/P9_SHARED_UI_KIT.md), [P10](docs/phases/P10_MOCK_DATA.md), [P11](docs/phases/P11_AGENT_ACCESS.md), [P12](docs/phases/P12_SCREENSHOT.md), [P14](docs/phases/P14_VALIDATOR.md), [P15](docs/phases/P15_RATE_LIMIT_RETRY.md), [P16](docs/phases/P16_OPENAPI_SLICER.md), [P17](docs/phases/P17_IMAGE_SHRINK.md), [P18](docs/phases/P18_DOCUMENT_TO_MARKDOWN.md) |
| How each phase runs | [docs/WORKFLOW.md](docs/WORKFLOW.md) |
| Toolbox design | [docs/design/HLD.html](docs/design/HLD.html), [docs/design/PROJECT_STRUCTURE.md](docs/design/PROJECT_STRUCTURE.md) |
| What a tool must provide | [docs/design/TOOL_CONTRACT.md](docs/design/TOOL_CONTRACT.md) |
| Code, API and UI conventions | [docs/conventions/](docs/conventions/) |
| Deploy, environment, cron, logs, rollback | [docs/DEPLOY_RUNBOOK.md](docs/DEPLOY_RUNBOOK.md) |
| Shared visual design system | [docs/design/DESIGN.md](docs/design/DESIGN.md) |
| Tool requirements | `tools/<slug>/README.md`, e.g. [Markdown to PDF](tools/markdown-to-pdf/README.md), [Mock Data](tools/mock-data/README.md), [OpenAPI Slicer](tools/openapi-slicer/README.md), [Validator](tools/validator/README.md), [Screenshot](tools/screenshot/README.md), [Image Shrink](tools/image-shrink/README.md), [Document to Markdown](tools/document-to-markdown/README.md) |
| Tool documents | `tools/<slug>/docs/`, e.g. `tools/markdown-to-pdf/docs/` |

## Use the tools from an AI agent

Agents can call the tools through their HTTP APIs. The list of tools that are ready for agents is at <https://goblin-toolbox.vercel.app/llms.txt>. Now: Markdown to PDF, Mock Data, OpenAPI Slicer, Validator, Screenshot, Image Shrink and Document to Markdown.

Without an install, give the agent the site: "Use https://goblin-toolbox.vercel.app to convert report.md to PDF."

With the skill, installed once, ask: "Use Goblin Box to convert report.md to PDF." The skill has a small script, so the agent needs a POSIX shell and `curl`.

- **Claude Code** (2.1.275 or later):

  ```
  /plugin install goblin-toolbox --marketplace nmtrong1000/goblin-toolbox
  ```

- **Codex and Cursor:**

  ```sh
  npx skills add nmtrong1000/goblin-toolbox --skill goblin-toolbox -a codex -a cursor
  ```

  This adds the skill to the current project. Add `-g` to install it for all your projects.

The agent needs network access to two hosts: `goblin-toolbox.vercel.app` for the APIs and `*.public.blob.vercel-storage.com` to download PDFs. Claude Code asks for permission when it needs to. The other two block the network by default:

- **Codex**, in `~/.codex/config.toml`:

  ```toml
  [sandbox_workspace_write]
  network_access = true

  [features.network_proxy]
  enabled = true
  domains = { "goblin-toolbox.vercel.app" = "allow", "*.public.blob.vercel-storage.com" = "allow" }
  ```

- **Cursor**, in `~/.cursor/sandbox.json`:

  ```json
  {
    "networkPolicy": {
      "default": "deny",
      "allow": ["goblin-toolbox.vercel.app", "*.public.blob.vercel-storage.com"]
    }
  }
  ```

For Codex, use both parts: `network_access = true` alone opens every host. The second host covers the public files of all Vercel Blob users, not only this site. These settings apply to all commands the agent runs. If you already have domain rules, add the two hosts to them.

## Requirements

- Node.js 26.x (LTS)
- pnpm 12.21.0 (Corepack can activate the pinned version)

## Setup and local development

```sh
corepack enable
pnpm install
pnpm start
```

`pnpm start` runs `vercel dev --local`, which starts every service in `vercel.json` (the Host, each tool's UI remote and API service) behind one address: <http://localhost:5173>. Each API service has its own health endpoint, e.g. <http://localhost:5173/api/tools/markdown-to-pdf/health>.

`pnpm build` builds every service. Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm test:ui` before opening a pull request.

## Adding a tool

```sh
pnpm new-tool <slug>
pnpm install
```

The script creates `tools/<slug>/` per `docs/design/TOOL_CONTRACT.md` and adds its services to `vercel.json`. Then fill in the tool's agent guide, `docs/AGENT_GUIDE.md`, and add the tool to a vault in `host/catalog.config.json`.
