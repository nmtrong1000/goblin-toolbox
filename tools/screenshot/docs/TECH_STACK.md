# Tech stack: Screenshot

Libraries this tool adds on top of the shared stack in [docs/design/TECH_STACK.md](../../../docs/design/TECH_STACK.md).

| Area | Choice |
|---|---|
| Browser | Chromium through `@goblin/browser-kit` (`puppeteer-core`, `@sparticuz/chromium` on Vercel), shared with Markdown to PDF |
| Device list | `KnownDevices` from `puppeteer-core` |
| Address guard | The per-request proxy in `@goblin/browser-kit` |
| Validation | Zod (shared stack), schema in `shared/` |
| UI icons | `lucide-react`, bundled by the UI remote |
| Test images | `pngjs`, in the API tests only |
