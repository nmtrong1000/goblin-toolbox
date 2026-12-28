# Screenshot

Takes the URL of a public web page and returns a PNG, JPEG or WebP image of it at desktop, tablet or phone size. Use it to check how a page looks: first screen, full page, one element or one area.

## When to use

- The image is taken after late images, web fonts and fade-ins are ready.
- Not supported: `localhost`, private addresses, pages behind a login, clicking or typing first, PDF output.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/screenshot` with a JSON body. Only `url` is required. Unknown fields are rejected.

| Field | Values | Default |
|---|---|---|
| `url` | public `http`/`https`, no user name or password, max 2048 characters | required |
| `device` | `desktop` (1280 x 800), `tablet` (768 x 1024, scale 2), `mobile` (390 x 844, scale 3), or a name such as `iPhone 15 Pro`. `mobile` and phone names send a phone user agent and touch | `desktop` |
| `width`, `height`, `scale` | custom screen instead of `device`: 320-1920, 200-2000, 1-3. Send `width` and `height` together | `scale` 1 |
| `fullPage` | `true`: the whole page | `false` |
| `selector` | CSS selector (max 500 characters): the first match only | none |
| `clip` | `{ "x", "y", "width", "height" }`: this area, in CSS pixels from the page's top left | none |
| `delay` | extra wait, 0-5000 ms | 0 |
| `format` | `png`, `jpeg`, `webp` | `png` |
| `quality` | 1-100, for `jpeg` and `webp` | 80 |

Send at most one of `fullPage`, `selector`, `clip`; with none you get the first screen.

Device names: https://goblin-toolbox.vercel.app/api/tools/screenshot/devices

Contract: https://goblin-toolbox.vercel.app/contracts/screenshot.yaml

## Run

One request gives one image. Use a new output name ending in `.png`, `.jpg` or `.webp`, to match `format`.

With the skill's script (`--json` also takes `@request.json`):

```sh
sh goblin.sh screenshot 'page.png' --json '{"url":"https://example.com"}' --print-header x-page-ready
```

Without the script, write the body to `request.json`; save the image as you like:

```sh
curl -sS --fail-with-body --max-time 90 -H 'content-type: application/json' --data-binary @request.json -D - -o page.png https://goblin-toolbox.vercel.app/api/tools/screenshot
```

It prints the headers, with `x-page-ready`. Exit code not 0: `page.png` is not an image, but maybe the error JSON.

## Check the result

- `x-page-ready: true`: loaded; only a script, request or iframe slower than 5 seconds can be missing. `false`: still loading after 15 seconds, or over 100 MB, so parts can be missing: tell the user.
- Look at the image before you describe it. If a cookie banner or a robot check covers the content, tell the user.
- Sides over 16,000 pixels are cut off (on `mobile`: after about 5,300 CSS pixels). For more of the page, use a custom size with `scale` 1.

## Errors

Errors are `{ "code", "message" }`.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix what `message` names |
| 400 | `URL_NOT_ALLOWED` | Tell the user only public pages work |
| 413 | `OUTPUT_TOO_LARGE` | Use `jpeg`, lower `scale`, a smaller area or no `fullPage` |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 4.49 MB: shorten it |
| 422 | `TARGET_NOT_FOUND` | Check `selector` or `clip` |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 502 | `PAGE_LOAD_FAILED` | Check the address, try once more, then tell the user |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

## Limits

- An image has at most 50,000,000 pixels and 4,400,000 bytes.
- A capture that takes over 50 seconds fails with 502.

## Privacy

- Our server opens the URL, so the site and its log see that visit.
- Neither the URL nor the image is stored, and the logs do not contain the URL.
- If the URL has a secret in it (a token, a private share link), explain this and ask the user first. Send nothing before they agree.

## Example

```json
{
  "url": "https://example.com/",
  "device": "mobile",
  "fullPage": true,
  "format": "jpeg",
  "quality": 90
}
```
