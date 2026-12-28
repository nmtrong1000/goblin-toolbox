# Markdown to PDF

Turn a Markdown file into a PDF with one HTTP call. No login. Do not install a converter or write one.

## When to use

- The user wants a PDF from Markdown text or a `.md` file.
- Supported: GitHub tables, task lists, code highlighting, Mermaid diagrams, math (`$...$` and `$$...$$`), YAML frontmatter, Vietnamese text and images from public URLs (PNG, JPEG, GIF, WebP, AVIF).
- Not supported: images from local files, SVG images, and any output other than PDF. An image that is not supported or cannot be loaded is missing in the PDF, and the API gives no error.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/markdown-to-pdf` with a JSON body: `markdown` (string) and `options` (object). Unknown fields are rejected.

Required options:

| Option | Values | Default |
|---|---|---|
| `pageSize` | `A4`, `A5`, `Letter`, `Legal` | `A4` |
| `orientation` | `portrait`, `landscape` | `portrait` |
| `margin` | `narrow`, `normal`, `wide` | `normal` |
| `pageNumbers` | `true`, `false` | `true` |
| `font` | `noto-sans`, `noto-serif` | `noto-sans` |
| `theme` | `default`, `classic` | `default` |
| `colors` | `text`, `heading`, `link`, each `#rrggbb` | `#1d1b18`, `#78351f`, `#a64f35` |
| `headingStyle` | `default`, `underline` | `default` |

The API does not fill in these defaults: always send all eight. Use the default values unless the user asks for something else.

Optional: `customMargins` (`top`, `right`, `bottom`, `left` in mm, 0-50), `pageNumberPosition` (`left`, `center`, `right`), `pageNumberFormat` (`current-total`, `current`).

All fields: https://goblin-toolbox.vercel.app/contracts/markdown-to-pdf.yaml

## Run

First check the document for confidential content (see Privacy).

Replace `report.md` and `report.pdf`; keep the quotes, and write a `'` in a file name as `'\''`. If the output file already exists, ask the user or use another name. Do not paste the document into the command.

```sh
tmp=$(mktemp -d) &&
iconv -f utf-8 -t utf-8 'report.md' > /dev/null &&
jq -n --rawfile markdown 'report.md' '{markdown: $markdown, options: {pageSize: "A4", orientation: "portrait", margin: "normal", pageNumbers: true, font: "noto-sans", theme: "default", colors: {text: "#1d1b18", heading: "#78351f", link: "#a64f35"}, headingStyle: "default"}}' > "$tmp/request.json" &&
if curl -sS --fail-with-body --max-time 90 -H 'content-type: application/json' --data-binary @"$tmp/request.json" -o "$tmp/response.json" https://goblin-toolbox.vercel.app/api/tools/markdown-to-pdf
then
  url=$(sed -n 's/.*"url":"\([^"]*\)".*/\1/p' "$tmp/response.json")
  curl -sS --fail --max-time 90 -o "$tmp/out.pdf" "$url" && mv "$tmp/out.pdf" 'report.pdf' ||
    { code=$?; echo 'PDF created but not saved:'; cat "$tmp/response.json"; (exit $code); }
else cat "$tmp/response.json" 2>/dev/null; false
fi
code=$?; rm -rf "$tmp"; (exit $code)
```

If `iconv` fails, the file is not UTF-8: tell the user. Without `jq`, build `request.json` with Python or Node instead; the other lines do not need `jq`. The response is `{ "url", "expiresAt" }`; the PDF is on a different host, `*.public.blob.vercel-storage.com`.

## Check the result

- The command exits with 0 and `head -c 4 report.pdf` prints `%PDF`. With any other exit code no new file was saved.
- After `PDF created but not saved`, the PDF is already online. Do not send the document again: download the `url` from the output, or give that link to the user.
- Tell the user where the file is. Do not print the Markdown, the request or the PDF.

## Errors

Errors are `{ "code", "message" }`. For a wrong body, `message` names the wrong field.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message`, then send again |
| 413 | `MARKDOWN_TOO_LONG`, `TOO_MANY_ASSETS`, `PAYLOAD_TOO_LARGE` | Tell the user which limit was passed |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 500, 504 | `RENDER_FAILED`, `STORAGE_FAILED`, `RENDER_TIMEOUT`, `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user. Do not make the PDF in another way unless the user asks.

## Limits

- 100,000 characters of Markdown.
- 10 images, 3 MB in total. 10 Mermaid diagrams.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The full Markdown text is sent to the server. It is not stored or logged. The server downloads the images in it from their URLs.
- The PDF is on a public link that is hard to guess. Anyone with the link can open it.
- A PDF older than 1 hour is deleted when the next PDF is created or when the daily cleanup runs, whichever comes first. It can stay online for up to about one day.
- If the document looks confidential (for example, it says "Confidential" or has passwords, personal data or contracts), explain these points and ask the user first. Send nothing before they agree.

## Example

```json
{
  "markdown": "# Report\n\nXin chào, \"Goblin\".\n\n- [x] Done\n",
  "options": {
    "pageSize": "A4",
    "orientation": "portrait",
    "margin": "normal",
    "pageNumbers": true,
    "font": "noto-sans",
    "theme": "default",
    "colors": { "text": "#1d1b18", "heading": "#78351f", "link": "#a64f35" },
    "headingStyle": "default"
  }
}
```
