# Markdown to PDF

Turns Markdown text or a `.md` file into a PDF, with code highlighting, Mermaid, math and Vietnamese. Use it when the user wants a PDF from Markdown. No login.

## When to use

- Images must be public PNG, JPEG, GIF, WebP or AVIF URLs. Others (local, `data:`, SVG, unreachable) are silently missing.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/markdown-to-pdf`, JSON `markdown` (string), `options` (object), no other fields.

Send all eight; the API fills in no defaults:

| Option | Values | Default |
|---|---|---|
| `pageSize` | `A4`, `A5`, `Letter`, `Legal` | `A4` |
| `orientation` | `portrait`, `landscape` | `portrait` |
| `margin` | `narrow`, `normal`, `wide` (10, 20, 25 mm) | `normal` |
| `pageNumbers` | boolean | `true` |
| `font` | `noto-sans`, `noto-serif` | `noto-sans` |
| `theme` | `default`, `classic` (compact) | `default` |
| `colors` | `text`, `heading`, `link`, each `#rrggbb` | `#1d1b18`, `#78351f`, `#a64f35` |
| `headingStyle` | `default`, `underline` | `default` |

Optional: `customMargins` (all of `top`, `right`, `bottom`, `left`, mm, 0-50; replaces `margin`), `pageNumberPosition` (`left`, `center`, `right`), `pageNumberFormat` (`current-total`, `current`). Page numbers need a ~10 mm bottom margin.

Contract: https://goblin-toolbox.vercel.app/contracts/markdown-to-pdf.yaml

## Run

Check Privacy first. Non-UTF-8 files break characters with no error.

With the skill:

```sh
sh goblin.sh markdown-to-pdf 'report.pdf' --text markdown='report.md' --json '{"options":{"pageSize":"A4","orientation":"portrait","margin":"normal","pageNumbers":true,"font":"noto-sans","theme":"default","colors":{"text":"#1d1b18","heading":"#78351f","link":"#a64f35"},"headingStyle":"default"}}' --download url
```

Without it (needs `jq`):

```sh
d=$(mktemp -d) && {
[ ! -e 'report.pdf' ] || { echo 'report.pdf exists'; false; } &&
jq -n --rawfile markdown 'report.md' '{markdown: $markdown, options: {pageSize: "A4", orientation: "portrait", margin: "normal", pageNumbers: true, font: "noto-sans", theme: "default", colors: {text: "#1d1b18", heading: "#78351f", link: "#a64f35"}, headingStyle: "default"}}' > "$d/q" &&
curl -sS --fail-with-body --max-time 90 -H 'content-type: application/json' --data-binary @"$d/q" -o "$d/a" https://goblin-toolbox.vercel.app/api/tools/markdown-to-pdf &&
curl -sS --fail --max-time 90 -o "$d/p" "$(jq -r .url "$d/a")" && mv "$d/p" 'report.pdf'
c=$?; [ $c = 0 ] || cat "$d/a" 2>/dev/null; rm -rf "$d"; (exit $c); }
```

PDF host: `*.public.blob.vercel-storage.com`.

## Check the result

- Exit code 0, and `head -c 4 report.pdf` prints `%PDF`.
- Saving failed but a PDF link is shown: download it, do not send again.

## Errors

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message` |
| 404 | `NOT_FOUND` | Use the URL in Request |
| 413 | `MARKDOWN_TOO_LONG`, `TOO_MANY_ASSETS`, `PAYLOAD_TOO_LARGE`, or no JSON body | Tell the user the limit |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 500, 504 | `RENDER_FAILED`, `STORAGE_FAILED`, `RENDER_TIMEOUT`, `INTERNAL_ERROR` | Retry once, then tell the user |

## Limits

- 100,000 characters of Markdown; request body under 4.5 MB.
- 10 images, 3 MB in total. 10 Mermaid diagrams.

## Privacy

- The full Markdown goes to the server; it is not stored or logged. The server downloads its images from their URLs.
- Anyone with the hard-to-guess PDF link can open it.
- A PDF older than 1 hour is deleted later: it can stay online for about one day.
- If the document looks confidential (for example, it says "Confidential" or has passwords, personal data or contracts), explain these points and ask the user first. Send nothing before they agree.

## Example

```json
{"markdown":"# A\n","options":{"pageSize":"A4","orientation":"portrait","margin":"normal","pageNumbers":true,"font":"noto-sans","theme":"default","colors":{"text":"#1d1b18","heading":"#78351f","link":"#a64f35"},"headingStyle":"default"}}
```
