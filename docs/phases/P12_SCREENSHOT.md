# Phase 12: Build tool Screenshot

**Goal:** Add the tool **Screenshot** to the Developer Tools vault. A user or an AI agent sends one public URL and gets an image of the page as a visitor sees it after everything has loaded: the first screen, the full page, one section or one area, on any device size.

**Complexity:** large. New tool (UI, API, shared schema) and a new server package, `packages/browser-kit`, that also serves Markdown to PDF. No Host UI change.

## Requirements

The tool's requirements are in [tools/screenshot/README.md](../../tools/screenshot/README.md), the API in [openapi.yaml](../../tools/screenshot/docs/openapi.yaml).

- **Shared browser code:** the Chromium start code and the public-address guard move from Markdown to PDF to `packages/browser-kit`. The output and limits of Markdown to PDF do not change, except for one security fix (see Decisions).
- **Out of scope:** HTML input and local pages, login, cookies, custom headers, clicking or typing first, closing cookie banners, sticky headers that repeat in a full-page image, PDF output, several screenshots in one request, drawing the area with the mouse, dark mode, hiding elements.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| S1 | `packages/browser-kit`: start and reuse Chromium, public-address check, per-request proxy; Markdown to PDF uses it | — | [x] |
| S2 | Create the tool and its request schema | — | [x] |
| S3 | API: devices, page readiness, capture, limits, errors, log line | S1, S2 | [x] |
| S4 | UI: form, result, download, `en` and `vi` | S2 | [x] |
| S5 | API contract, agent guide, READMEs, design docs | S1–S4 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- API tests use a local fixture server and real Chromium, and compare pixels: device sizes, full page, section, area, lazy images, slow images, fade-in content, a page that never ends loading.
- Private addresses: images, `fetch`, WebSocket, workers, `sendBeacon`, WebRTC and redirects never reach a private listener.
- Speed: Chromium starts once, five requests at the same time do not mix, a warm simple page takes less than 2 seconds.
- After the merge, on production: 5 public sites that load images on scroll, desktop and mobile, full page; `http://169.254.169.254/` gets `400`; an agent with the skill compares desktop and mobile of one site.

## Decisions

- Public pages only (user, PLANNING).
- One section and one area can be captured too, on every device (user, PLANNING).
- Shared browser code goes to its own package, not to `packages/server-kit`, so APIs without a browser do not get Chromium in their bundle (user, PLANNING).
- No own rate limit; the shared firewall rule applies (user, PLANNING).
- No component moves to `packages/ui-kit` (user, PLANNING). The number field of Mock Data was a candidate.
- Guard as a proxy (PLANNING): each request gets its own local proxy that checks the address when it connects. Request interception in Puppeteer does not see WebSocket traffic, and a check before the request is open to DNS rebinding.
- Size limit in image pixels (PLANNING): Chromium draws wrong pixels after 16,384, so the width and the height are cut at 16,000 image pixels at any scale.
- Security fix in Markdown to PDF (IMPLEMENTATION): Node skips the DNS check when a URL holds an IP address, so an image URL such as `http://127.0.0.1/a.png` was fetched. Such private addresses are now refused, on the first URL and after each redirect.
- Two browser modes (IMPLEMENTATION): `getBrowser()` keeps the old Chromium settings for Markdown to PDF. `getBrowser({ untrustedPages: true })` is for pages of other people: it drops the settings that let a page read local files and turn off web security.
- `#tests/*` import alias (IMPLEMENTATION): for a helper that several test files share; added to `CODE_CONVENTIONS.md`.
- `load` event (PLANNING): the wait ends after 5 seconds, because one image that never answers blocks the event forever.
- Chromium on Vercel (TESTING): it has no GPU and repeated the start of the page after 8,192 image pixels, while local Chrome was right. `--disable-gpu-compositing` fixes it and keeps WebGL. Only a run on Linux with `@sparticuz/chromium` finds such a problem; CI does that.
- Large images (REVIEW): an image over 50,000,000 pixels gets `413` before it is taken, and an instance takes one image over 5,000,000 pixels at a time. A page that blocks during its own screenshot is stopped, so it cannot hold up the others. A larger one can use more than the 2 GB of a function.
- Late content (REVIEW): scripts, style sheets, `fetch` and iframes are waited for too, up to 5 seconds each. Without this, a page that renders with JavaScript was captured with its loading state and marked as ready.
- Hostile pages (REVIEW): one page could stop the API for everyone. Now one browser message has at most 32 MB, each request has its own DNS resolver with a time limit, popups are blocked, a page loads at most 100 MB, and a request ends after 50 seconds.
- No extra fonts (user, REVIEW): the tool is mainly for English and Vietnamese pages, and both are shown correctly. Fonts for other languages and emoji are added when there is a real need.
- Scrolling (HUMAN REVIEW): the trial with an AI agent showed that Wikipedia's "Related articles" and six product images on apple.com were missing, with `x-page-ready: true`. These pages load a part only while it crosses an edge of the screen, and steps of a full screen jumped over it. The tool now waits for late scripts, then scrolls in steps of a quarter screen.

## Verification

On the preview deployment and on production (2026-12-28). [PR #12](https://github.com/nmtrong1000/goblin-toolbox/pull/12) was merged as `c471e90`.

- **Full page:** the Wikipedia article "Goblin" on `mobile` gave 1170 × 8337 px on both. The preview image was checked by eye: it goes down to the footer and has the three related articles.
- **Section and custom size (preview):** the infobox alone, and 1440 × 900 px at scale 1.
- **Private addresses (preview):** `169.254.169.254`, `127.0.0.1`, `localhost`, `[::1]`, `10.0.0.1`, `2130706433` and a public host name that points to `127.0.0.1` all got `400` `URL_NOT_ALLOWED`. Production was checked with the first one.
- **Markdown to PDF (preview):** a public image is in the PDF; `http://127.0.0.1/a.png` is not fetched.
- **Time on production:** about 7 seconds for the article, 23 seconds for the first screen of vnexpress.net.
- **CI:** a run takes about 9 minutes, before this phase about 4.
- **Not run:** the 5 public sites on desktop and mobile, and the agent that compares two devices.
