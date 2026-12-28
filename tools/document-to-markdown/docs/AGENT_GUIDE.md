# Document to Markdown

Turns a PDF, DOCX or HTML file into Markdown text. Use it when the user wants Markdown from such a file, or to read one with fewer tokens. Scanned files do not work (no OCR).

## When to use

- DOCX and HTML keep headings, lists, links, tables, bold, italic and code blocks.
- A PDF gives the text in reading order, also with two columns. Headings, lists and tables can be lost, and a table or text below columns can come out in the wrong order.
- Not supported: PPTX, XLSX, EPUB, `.doc`, a page given only by its URL.
- Left out: images (their alternative text stays); navigation, scripts and hidden elements of HTML; equations, comments, headers, footers and automatic caption numbers of DOCX.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/document-to-markdown`. The body is the file itself, not JSON and not a form. The `content-type` header is required, because it alone says the kind:

| File | `content-type` |
|---|---|
| `.pdf` | `application/pdf` |
| `.docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `.html`, `.htm` | `text/html` |

For HTML that is not UTF-8 and does not name its charset, add it: `text/html; charset=windows-1258`.

All fields: https://goblin-toolbox.vercel.app/contracts/document-to-markdown.yaml

## Run

First decide whether the document can be confidential (see Privacy). Set the file names and `content-type`.

With the skill's script:

`sh goblin.sh document-to-markdown 'report.md' --file 'report.pdf' --type application/pdf --max-bytes 4400000`

Without the script (this overwrites `report.md`; if it exists, ask the user or use another name):

```sh
tmp=$(mktemp) &&
curl -sS --fail-with-body --max-time 90 -H 'content-type: application/pdf' --data-binary @'report.pdf' -o "$tmp" https://goblin-toolbox.vercel.app/api/tools/document-to-markdown &&
cat "$tmp" > 'report.md'
code=$?; [ $code -ne 22 ] || cat "$tmp"; rm -f "$tmp"; (exit $code)
```

## Check the result

- Exit code 0 and `report.md` is not empty. Otherwise nothing was saved: the script prints `error <code>: <message>`; `curl` exit code 22 prints the API error.
- Read only the parts you need, for example `head -n 20 report.md`.
- Tell the user where the file is. For a PDF, also that headings, tables and their order may need a check.

## Errors

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_DOCUMENT` | Empty, broken, password, or wrong `content-type`. Check the kind, then tell the user |
| 404 | `NOT_FOUND` | Use `POST` and the URL above |
| 413 | `PAYLOAD_TOO_LARGE`, or no JSON | File, unpacked content or Markdown too large. Tell the user |
| 415 | `UNSUPPORTED_TYPE` | Send one of the three `content-type` values |
| 422 | `NO_TEXT_FOUND` | No text, for example a scan. Tell the user |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |
| 504 | `CONVERT_TIMEOUT` | File too complex, or server busy. Wait 60 seconds, try once more, then tell the user |

## Limits

- One file per request. The file and the Markdown: each at most 4,400,000 bytes.
- At most 30 seconds for one conversion, including the wait for other conversions.

## Privacy

- The whole file is sent to the server and converted in memory. The file and the Markdown are not stored and not logged.
- Judge from the user's words, the file name and text already read. Do not decode a PDF or DOCX for this.
- If the user said that the document is not confidential, go on. If it can be confidential (for example, a contract, a payslip, passwords or personal data), or you are not sure, explain this and ask the user first. Send nothing before they agree.

## Example

```sh
curl -sS --fail-with-body --max-time 90 -H 'content-type: text/html' --data-binary '<h1>Report</h1><p>Xin chào, <b>Goblin</b>.</p>' https://goblin-toolbox.vercel.app/api/tools/document-to-markdown
```

The output is:

```markdown
# Report

Xin chào, **Goblin**.
```
