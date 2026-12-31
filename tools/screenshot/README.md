# Screenshot

Belongs to the **Image Tools** vault. Captures a public web page as an image, as a visitor sees it after everything has loaded.

## Functional requirements

- **Input:** one `http` or `https` URL. Public addresses only, on any port that Chromium allows. A URL with a user name or password is refused.
- **Device:** `desktop` (1280 × 800, scale 1, the default), `tablet` (768 × 1024, scale 2, touch), `mobile` (390 × 844, scale 3, touch, mobile user agent), or any device name in Puppeteer's list, for example `iPhone 15 Pro`. `GET /api/tools/screenshot/devices` returns all names with their sizes.
- **Custom size** instead of a device: `width` 320–1920 and `height` 200–2000, always both, and `scale` 1–3 (default 1).
- **What to capture**, at most one of:
  - nothing set: the first screen;
  - `fullPage`: the whole page, also the part that needs scrolling. A page that does not fit one response comes in parts: `x-page-next-offset` is the `offset` of the next request. A part that is too large is taken again with less height;
  - `selector`: the first element that matches a CSS selector, rounded out to whole CSS pixels;
  - `clip`: an area `{ x, y, width, height }` in CSS pixels from the top left corner of the page, also on right-to-left pages. The part outside the page is cut off.
- **Page ready:** before the image is taken, the tool waits for the `load` event and web fonts (at most 5 seconds together), scrolls through the page in steps of a quarter screen when more than the first screen is captured, waits until every image and font has loaded or failed and the network has been quiet for 500 ms, and moves animations and transitions to their end. A script, style sheet, `fetch` or iframe that is still loading is waited for up to 5 seconds, so a page that renders after a request is complete and a long poll does not block the image. These steps have 15 seconds together. Then it waits `delay` milliseconds (0–5,000).
- **Page not ready in time:** the image is taken anyway and `x-page-ready` is `false`. The UI then says that the page may not be complete.
- **Output:** PNG (default), JPEG or WebP; `quality` 1–100 (default 80) for JPEG and WebP. The API returns the image itself.
- **Correct size:** one CSS pixel is `scale` image pixels. An image is at most 16,000 image pixels wide and high, because Chromium draws wrong pixels after 16,384. A full page goes on in the next part; of a larger area or element the rest is cut off. An element with `height: 100vh` keeps the height of the screen in a full-page image. A page that is wider than a phone screen is zoomed out as on the real phone.
- **UI:** enter a URL, choose the device and what to capture, see the image and download it. The UI asks for all parts of a long page, shows them below each other and downloads them as separate images in one ZIP.

### Not supported

HTML input and local pages, login, cookies and custom headers, clicking or typing first, closing cookie banners, removing sticky headers that repeat, PDF output, several images in one request, drawing the area with the mouse, dark mode, hiding elements.

### Known limits

- A page whose images never finish loading is captured after 15 seconds with `x-page-ready: false`.
- `selector` scrolls through the first 50,000 CSS pixels of the page to load lazy content; below that it can be missing.
- A page that scrolls inside an element instead of the document: `fullPage` shows one screen. `selector` scrolls to its element, but a part that the scroll area hides stays hidden.
- Popups never open. A page can load at most 100 MB; what comes after that fails to load.
- Scroll-driven animations are shown at their end.
- A host name must be in public DNS.
- Chromium on Vercel has only the font Open Sans. Text in Chinese, Japanese, Korean, Thai, Arabic or Hindi, and emoji, is missing when the page does not bring its own font.
- The browser does not hide that it is automated. Some sites then show a block page, and the image shows that page.

## Non-functional requirements

- **Private addresses:** every request of the page goes through a proxy on the same machine, made for that one request (`@goblin/browser-kit`). It checks the address when it connects, so redirects, scripts, `fetch`, WebSocket and workers are covered, and a host name cannot change its address after the check. WebRTC cannot send around the proxy.
- **Privacy:** nothing is stored. Logs hold only the device, format, image size, duration, ready or not, and outcome; never the URL.
- **Limits:** the main document must load in 20 seconds and the whole request must end in 50 seconds. The image has at most 50,000,000 pixels, which keeps memory below the 2 GB of a function, and at most 4,400,000 bytes, below Vercel's 4.5 MB response limit. An instance takes one image over 5,000,000 pixels at a time; pages load in parallel.
- **Long pages:** the limits of time, pixels and bytes are for one part. Each part opens the page again.
- **Speed:** Chromium starts once per running instance. A warm simple page takes less than 2 seconds on a local machine.

Time for one request on a warm instance, measured by `api/tests/performance.test.ts` (Mac, local Chrome 159). 500 ms of each is the required quiet time after the last request:

| Page | Time |
|---|---:|
| Simple page, first screen | 0.7 s |
| 5,000 px with 5 lazy images, full page | 1.4 s |
| 16,000 px, full page | 2.4 s |

Peak memory of the API and the production Chromium together, without file cache (Docker, linux/amd64 emulated on a Mac, limited to 2 GB and 1 CPU; full pages with noisy images; every request got its image):

| Captures at once | Phone, 1170 × 15,999 | Largest image, 5700 × 8760 |
|---:|---:|---:|
| 1 | 0.7 GB | 0.9 GB |
| 5 | 1.0 GB | 1.2 GB |

These are not measurements of a Vercel function.

## Operations

How to deploy, set variables and read logs is in [docs/DEPLOY_RUNBOOK.md](../../docs/DEPLOY_RUNBOOK.md). This section lists only what this tool adds.

- Function settings: `maxDuration` 60 seconds; no bundled files.
- Environment variables: `LOCAL_CHROME_PATH` (local only, optional), the Chrome executable for local use. Linux CI and Vercel use `@sparticuz/chromium`.
- Cron jobs: none.

## API examples

Full page on a phone:

```sh
curl -sS --fail-with-body -X POST "$BASE_URL/api/tools/screenshot" \
  -H 'content-type: application/json' \
  -o page.png \
  -d '{"url":"https://example.com/","device":"mobile","fullPage":true}'
```

One section on a custom screen:

```sh
curl -sS --fail-with-body -X POST "$BASE_URL/api/tools/screenshot" \
  -H 'content-type: application/json' \
  -o section.png \
  -d '{"url":"https://example.com/","width":1440,"height":900,"scale":2,"selector":"h1"}'
```

Errors use `{ "code", "message" }`; a `429` also has the header `Retry-After` and the field `retryAfterSeconds`: wait that many seconds, then send the request again.

## Design

| Document | Content |
|---|---|
| [UI.md](docs/UI.md) | Layout, form, result, states |
| [TECH_STACK.md](docs/TECH_STACK.md) | Libraries the tool adds |
| [openapi.yaml](docs/openapi.yaml) | API contract |
| [AGENT_GUIDE.md](docs/AGENT_GUIDE.md) | How AI agents call the API |
