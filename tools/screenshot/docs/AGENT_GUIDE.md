# Screenshot

Get an image of a public web page with one HTTP call. No login. Do not install a browser or write a script.

## When to use

- The user wants to see or check how a public web page looks on a desktop, tablet or phone.
- It can capture the first screen, the full page, one section or one area.
- The image is taken after late images, web fonts and fade-in content are ready.
- Not supported: `localhost`, private addresses, pages behind a login, clicking or typing first, PDF output.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/screenshot` with a JSON body. Only `url` is required. Unknown fields are rejected.

| Field | Values | Default |
|---|---|---|
| `url` | public `http` or `https` address | required |
| `device` | `desktop` (1280 x 800), `tablet` (768 x 1024, scale 2), `mobile` (390 x 844, scale 3), or a device name such as `iPhone 15 Pro`. `mobile` and phone names also send a phone user agent and touch | `desktop` |
| `width`, `height`, `scale` | custom screen instead of `device`: 320-1920, 200-2000, 1-3. Send `width` and `height` together | `scale` 1 |
| `fullPage` | `true`: the whole page; a long page comes in parts | `false` |
| `offset` | only with `fullPage`: start this many CSS pixels below the top, to get the next part | 0 |
| `selector` | CSS selector: only the first element that matches | none |
| `clip` | `{ "x", "y", "width", "height" }`: only this area, in CSS pixels from the top left of the page | none |
| `delay` | extra wait, 0-5000 ms | 0 |
| `format` | `png`, `jpeg`, `webp` | `png` |
| `quality` | 1-100, for `jpeg` and `webp` | 80 |

Send at most one of `fullPage`, `selector` and `clip`. Without them you get the first screen.

All device names: https://goblin-toolbox.vercel.app/api/tools/screenshot/devices

All fields: https://goblin-toolbox.vercel.app/contracts/screenshot.yaml

## Run

Write the body to `request.json` and choose the output name; keep the quotes. If the output file already exists, ask the user or use another name. Use the file ending of `format`: `.png`, `.jpg` or `.webp`.

```sh
tmp=$(mktemp -d) &&
if curl -sS --fail-with-body --max-time 90 -H 'content-type: application/json' --data-binary @'request.json' -D "$tmp/headers" -o "$tmp/image" https://goblin-toolbox.vercel.app/api/tools/screenshot
then mv "$tmp/image" 'page.jpg' && grep -iE '^x-page-(ready|next-offset)' "$tmp/headers"
else cat "$tmp/image" 2>/dev/null; false
fi
code=$?; rm -rf "$tmp"; (exit $code)
```

For several devices, send one request for each device, one after the other.

## Check the result

- The command exits with 0 and prints `x-page-ready`. With any other exit code no image was saved.
- `x-page-ready: true`: the page finished loading; only a script, request or iframe that takes over 5 seconds can be missing. `false`: the page was still loading after 15 seconds, so parts can be missing. Tell the user.
- Open the image and look at it before you describe it. A cookie banner or a "are you a robot" page can cover the content: tell the user.
- `x-page-next-offset: 16000` (only with `fullPage`): the page goes on below this image. Send the same request with `"offset": 16000` and another output name, and repeat until this header is missing. An image is at most 16,000 pixels high: on `mobile` one part is about 5,300 CSS pixels. Some pages never end; stop when the user has enough.

## Errors

Errors are `{ "code", "message" }`. For a wrong body, `message` names the wrong field.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the field in `message`, then send again |
| 400 | `URL_NOT_ALLOWED` | The address is local or private. Tell the user that only public pages work |
| 413 | `OUTPUT_TOO_LARGE` | Use `jpeg`, a lower `scale`, a smaller area or no `fullPage` |
| 422 | `TARGET_NOT_FOUND` | Check `selector` or `clip` against the page |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 502 | `PAGE_LOAD_FAILED` | Check the address, try once more, then tell the user |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user.

## Limits

- One image for each request, at most 50,000,000 pixels and 4,400,000 bytes.
- One request can take up to 60 seconds.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The server opens the URL. The page and its log see a visit from our server.
- Nothing is stored: not the URL, not the image. The logs do not contain the URL.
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
