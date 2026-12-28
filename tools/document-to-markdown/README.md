# Document to Markdown

Belongs to the **Document Tools** vault. Turns one PDF, DOCX or HTML file into Markdown. The opposite direction is [Markdown to PDF](../markdown-to-pdf/README.md).

## Functional requirements

- **DOCX and HTML:** headings keep their level, lists their order and nesting, links their text and address. Tables become Markdown tables. Bold, italic and code blocks are kept.
- **HTML:** scripts, styles, navigation, form controls with their labels, and hidden elements are removed. Other text inside a form stays, because some sites put the whole page in a form. Hidden means the `hidden` attribute or an inline `display:none`. Content hidden by a CSS class stays.
- **Tables:** the first row is always the header, because a Markdown table needs one. Merged cells become blank cells. A table that holds a heading, a code block or another table is written as normal text.
- **PDF:** the text of every page in reading order, also with two columns, with paragraphs kept apart. Headings, lists and tables are best effort: a table can lose its rows, and a table or text below columns can come out in the wrong order. A paragraph that crosses a page stays in two parts. A page number line `<page> / <total>` at the end of a page is removed.
- **DOCX:** equations, comments, deleted tracked text, headers, footers and simple fields (for example caption numbers) are left out. A numbered list always starts at 1.
- **Images:** left out; their alternative text stays.
- **Text:** Vietnamese and other non-ASCII text is the same as in the file. The charset of an HTML file comes from `content-type`, then from the file, then UTF-8.
- **No text:** a file without readable text, for example a scan, gives an error. A PDF with some scanned pages returns the text of the other pages.
- **UI:** drop or choose a file, see the Markdown, copy it, download it, clear it. The file name is the original name with `.md`.
- **API:** `POST /api/tools/document-to-markdown` takes the file itself as the body and returns `text/markdown`. No authentication; the shared rate limit applies.

Not supported: OCR, PPTX, XLSX, EPUB, fetching a page from a URL, keeping images.

## Non-functional requirements

- **Limits:** at most 4,400,000 bytes for one file, 30 seconds for one conversion including its wait, and 800 MB of memory for one conversion (640 MB of it for JavaScript). The Markdown can have at most 4,400,000 bytes, because Vercel limits the size of a response.
- **Isolation:** each conversion runs in its own child process, which is stopped when it is too slow, needs too much memory or the client goes away. One function instance runs two conversions at a time; more requests wait, so two slow files can delay other files.
- **Privacy:** the API works in memory. It stores nothing, writes no file, and logs only metadata: kind, sizes, duration and outcome.

## Operations

How to deploy, set variables and read logs is in [docs/DEPLOY_RUNBOOK.md](../../docs/DEPLOY_RUNBOOK.md). This tool adds:

- Function settings: `maxDuration` 60 seconds; no bundled files.
- Environment variables: none.
- Cron jobs: none.

## API example

```sh
curl -sS --fail -H 'content-type: application/pdf' \
  --data-binary @report.pdf -o report.md \
  "$BASE_URL/api/tools/document-to-markdown"
```

Errors use `{ "code", "message" }`; a `429` also has the header `Retry-After` and the field `retryAfterSeconds`: wait that many seconds, then send the request again.

## Design

| Document | Content |
|---|---|
| [0001_PDF_LIBRARY.md](docs/spikes/0001_PDF_LIBRARY.md) | Library choice, with results on the fixtures |
| [AGENT_GUIDE.md](docs/AGENT_GUIDE.md) | How an AI agent calls the API |
| [openapi.yaml](docs/openapi.yaml) | API contract |
