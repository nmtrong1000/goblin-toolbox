# Phase 18: Build tool Document to Markdown

**Goal:** a user or an AI agent sends one PDF, DOCX or HTML file and gets Markdown with the same text, headings, lists, links and tables.

**Complexity:** medium. A new tool (UI and API), a binary body option in `packages/server-kit`, a file upload helper in `packages/ui-kit`, and one fix in Markdown to PDF.

## Requirements

Functional and non-functional requirements are in [tools/document-to-markdown/README.md](../../tools/document-to-markdown/README.md).

- **Out of scope:** OCR for scanned files; PPTX, XLSX and EPUB; fetching a page from a URL; keeping images; page numbers, headers and footers as separate data.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| C1 | Scaffold the tool and its shared package, function settings | — | [x] |
| C2 | `createApp()` route option for a binary body | — | [x] |
| C3 | `postFile()` in ui-kit with the error mapping of `postJson()` | — | [x] |
| C4 | Conversion in its own process with limits, and the API | C1, C2 | [x] |
| C5 | UI: drop or choose a file, view, copy, download | C1, C3 | [x] |
| C6 | Agent guide, `openapi.yaml`, vault entry, docs | C4 | [x] |
| C7 | Fix: text copied from a PDF made by Markdown to PDF has wrong words with `ị` | — | [x] |
| C8 | Trial with an AI agent on the local stack | C5, C6 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- API tests with fixtures for DOCX, HTML, PDF (Vietnamese, two columns, scanned, password), broken files, the size limit, the time limit and the memory limit.
- No content of a file in the logs, no storage call and no file written.
- Haiku answers the same questions from the original file and from the Markdown.
- After the merge, on production: convert a 4 MB PDF and record the duration.

## Verification

Locally (2026-12-27):

- **Linux:** the function from `vercel build` ran in a Linux x64 container with 2 GB of memory, one CPU and a read-only file system. PDF, DOCX and HTML gave the expected Markdown. Three hostile PDF files got `504` after 30 seconds; the next PDF took 0.7 seconds and no process was left. Two DOCX files that unpack to 240 MB each, sent together, got `413`; both conversions together used at most 1.5 GB.
- **AI agent (C8):** Haiku gave 60 of 60 correct answers in 12 runs. With the Markdown of an article it used 64,793 input tokens for one run, with the HTML 115,707 to 172,070. All numbers are in [the spike](../../tools/document-to-markdown/docs/spikes/0001_PDF_LIBRARY.md).

On the preview deployment and on production (2026-12-28). [PR #9](https://github.com/nmtrong1000/goblin-toolbox/pull/9) was merged as `dea44bc`.

- **Large PDF:** a text PDF of 3.8 MB with 4,589 sections took 3.8 seconds on the preview and 7.4 seconds on production, with the upload. All sections are there. The Run command of the guide gave the same result on both.
- **Other files:** a DOCX file is correct on both; HTML and a PDF with a large image are correct on the preview.
- **Errors (preview):** a scan got `422`, a PDF with a password `400`, a file that is too large `413` and a wrong type `415`.
- **`ị` (preview):** a PDF made by Markdown to PDF with "nghị kiểm tra, đề nghị, thị trường, giá trị" came back as the same text.
- **Not run on Vercel:** the hostile files.

## Decisions

- PDF library (PLANNING): `@firecrawl/pdf-inspector`. Trial results are in [the spike](../../tools/document-to-markdown/docs/spikes/0001_PDF_LIBRARY.md).
- Raw body (PLANNING): the body is the file itself, not JSON with base64, so an agent sends it with one `curl` command and the file can use the whole body limit.
- Child process (REVIEW): a small hostile file can block the process for a long time or use more than 1 GB of memory. The plan was a worker thread, but native PDF code goes on after a worker is stopped, and nothing limits its memory: four PDF files of 6 KB stopped every later PDF conversion. A child process can always be stopped. One function instance runs two conversions at a time, so that both fit into its 2 GB.
- Fix in Markdown to PDF (PLANNING): the user asked to fix the `ị` bug in this phase, because a PDF made by our own tool failed the Vietnamese test with every library.
- Forms (HUMAN REVIEW): the first requirement was to remove forms. The user approved to remove only the controls and labels, because ASP.NET and SharePoint pages put the whole page in a form.
- File drop area (IMPLEMENTATION): the user chose `packages/ui-kit`, because Image Shrink (phase 17) needs it too. Phase 17 owns `FileDropZone`, the binary body parser in server-kit and `postFile()`; both branches hold the same files.
