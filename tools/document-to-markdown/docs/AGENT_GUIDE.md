# Document to Markdown

Turn a PDF, DOCX or HTML file into Markdown with one HTTP call. No login. Do not install a converter or write one.

## When to use

- The user wants Markdown from a `.pdf`, `.docx`, `.html` or `.htm` file.
- You must read such a file. The Markdown of an HTML page is usually much smaller than the page, so it costs fewer tokens.
- DOCX and HTML keep headings, lists, links, tables, bold, italic and code blocks. For a PDF, the text comes in reading order, also with two columns, but headings, lists and tables can be lost, and a table or text below columns can come out in the wrong order.
- Not supported: scanned files (no OCR), PPTX, XLSX, EPUB, `.doc`, and a page given only by its URL. Images are left out; only their alternative text stays. Equations, comments, headers, footers and automatic numbers in captions of a DOCX are left out too.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/document-to-markdown`. The body is the file itself, not JSON and not a form. The `content-type` header is required and says the kind:

| File | `content-type` |
|---|---|
| `.pdf` | `application/pdf` |
| `.docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `.html`, `.htm` | `text/html` |

For HTML that is not UTF-8 and does not name its charset, add it: `text/html; charset=windows-1258`.

All fields: https://goblin-toolbox.vercel.app/contracts/document-to-markdown.yaml

## Run

First decide whether the document can be confidential (see Privacy).

Set `type` from the table, and replace `report.pdf` and `report.md`; keep the quotes, and write a `'` in a file name as `'\''`. If the output file already exists, ask the user or use another name.

```sh
type='application/pdf'
tmp=$(mktemp) &&
if curl -sS --fail-with-body --max-time 90 -H "content-type: $type" --data-binary @'report.pdf' -o "$tmp" https://goblin-toolbox.vercel.app/api/tools/document-to-markdown
then cat "$tmp" > 'report.md'
else code=$?; [ $code -ne 22 ] || cat "$tmp"; (exit $code)
fi
code=$?; rm -f "$tmp"; (exit $code)
```

## Check the result

- The command exits with 0 and `report.md` is not empty. With any other exit code, no file was saved. With 22 the output is the API error.
- Look at the first lines with `head -n 20 report.md`. Do not print the whole file; read only the parts you need.
- For a PDF, tell the user that headings, tables and the order around them may need a check.
- Tell the user where the file is.

## Errors

Errors are `{ "code", "message" }`.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_DOCUMENT` | The file is empty, broken, has a password, or is not the kind in `content-type`. Check the kind, then tell the user |
| 413 | `PAYLOAD_TOO_LARGE`, or no JSON | The file, its unpacked content or its Markdown is too large. Tell the user |
| 415 | `UNSUPPORTED_TYPE` | Send one of the three `content-type` values |
| 422 | `NO_TEXT_FOUND` | The file has no text, for example a scan. Tell the user |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 504 | `CONVERT_TIMEOUT` | The file is too complex, or the server is busy. Wait 60 seconds, try once more, then tell the user |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user.

## Limits

- One file per request, at most 4,400,000 bytes.
- At most 30 seconds for one conversion.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The whole file is sent to the server. The server converts it in memory. The file and the Markdown are not stored and not logged.
- Decide from what the user said, the file name and any text you have already read. Do not decode a PDF or DOCX only for this check.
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
