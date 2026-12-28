# Tech stack: Markdown to PDF

Libraries this tool adds on top of the shared stack in [docs/design/TECH_STACK.md](../../../docs/design/TECH_STACK.md). *Verified* means it ran in spike 0001.

| Area | Choice |
|---|---|
| Browser automation | `puppeteer-core` (*verified*), through `@goblin/browser-kit`, shared with Screenshot |
| Serverless Chromium | `@sparticuz/chromium` (*verified*), through `@goblin/browser-kit` |
| Markdown | markdown-it (*verified*) |
| Task lists | markdown-it-task-lists (*verified*) |
| Math | `@vscode/markdown-it-katex` + KaTeX (*verified*) |
| Highlighting | highlight.js (*verified*) |
| Diagrams | Mermaid (*verified*) |
| HTML sanitizer | DOMPurify (*verified*) |
| Renderer bundler | esbuild (*verified*) |
| Image fetching and IP classification | undici, address check from `@goblin/browser-kit`, DNS lookup bound to the request connection, manual redirect validation |
| Storage | `@vercel/blob` (*verified*) |
| Editor | CodeMirror 6 (`codemirror`, `@codemirror/lang-markdown`); the core `@codemirror/*` and `@lezer/*` packages are shared Module Federation singletons (`codeMirrorSingletons`, [ADR 0004](../../../docs/design/decisions/0004_SHARED_CODEMIRROR.md)); the editor and the Goblin syntax theme come from the ui-kit `CodeEditor` |
| UI icons | `lucide-react`, bundled by the UI remote (not a shared Module Federation singleton) |
| Markdown formatter | Prettier standalone with the built-in Markdown plugin |
| Fonts | `@fontsource` Noto Sans, Noto Serif, Noto Sans Mono (OFL; packaged subsets include latin, latin-ext and Vietnamese) |
| Match test | pngjs + pixelmatch; `pdftoppm` (poppler-utils) in CI |
