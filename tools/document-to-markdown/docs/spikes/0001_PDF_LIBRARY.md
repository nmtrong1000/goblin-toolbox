# Spike 0001: Libraries for Document to Markdown

- **Date:** 2026-12-27
- **Goal:** choose the libraries on Node, or move PDF to a Python service if none passes.
- **Where:** macOS on arm64, Node.js 26. The finished API was also built with `vercel build` and ran in a Linux x64 container with a read-only file system.
- **Decision:** stay on Node. PDF: `@firecrawl/pdf-inspector`. DOCX: `mammoth`, then `turndown`. HTML: `turndown`. Tables: our own rules (see below).

## PDF

| Check | `@firecrawl/pdf-inspector` 1.27.2 | `edgeparse` 0.2.3 | `unpdf` 3.1.0 (for comparison) |
|---|---|---|---|
| License | MIT | Apache-2.0 | MIT |
| Vietnamese text, Arial | 14 of 14 paragraphs | 14 of 14 | 14 of 14 |
| Vietnamese text, PDF from Markdown to PDF | 0 of 14 | 0 of 14 | 0 of 14 |
| The same after the font fix below | 14 of 14 | not run | 14 of 14 |
| Two columns: CSS columns, placed blocks, rows drawn across both columns | pass, pass, pass | fail, fail, fail | pass, pass, fail |
| Scanned page | no text, says "scanned" | returns a false title | empty text |
| Password | error | no error | error |
| Reads from memory | yes | no, only a file path | yes |
| Prebuilt binary for Linux x64 | yes | in the package, but the loader does not find it | not needed |

`edgeparse` is not usable: it does not load as published, needs a file on disk and mixes columns.

**Font fix.** Text from our own PDFs was wrong in every library: "nghị kiểm" was read as "nghịkiểm". With the font feature `ccmp`, Noto Sans draws `ị` as two glyphs. Markdown to PDF now turns `ccmp` off. PDFs made before this change still have the problem. The test file `vietnamese.pdf` is `vietnamese.md` printed by Markdown to PDF after the change.

## DOCX and HTML

- `mammoth` 1.13.1 marks a table header only when Word marks it, so the tool makes the first row the header.
- `turndown-plugin-gfm` breaks table cells that hold paragraphs. `@joplin/turndown-plugin-gfm` does not, but it writes a table with a list as raw HTML with its scripts, joins words around a nested table and writes a wrong divider row for merged cells. The tool uses it only for strikethrough and task lists.
- `node-html-markdown` 2.0.0 also passes, but keeps hidden elements and needs a second parser to remove them.

## Hostile files

| Input | Result without a limit |
|---|---|
| HTML, 27 KB, 3,000 nested lists | 5.4 seconds; the time grows faster than the size |
| DOCX, 52 KB, 300,000 paragraphs when unpacked | 4.1 seconds, 1.8 GB of memory |
| PDF, 6 KB, one page with 200,000 text commands | more than 30 seconds of native work |
| PDF, 5 KB, 20 pages with the same large content | about 2 GB of native memory |

A timer in the same thread cannot stop this work. A worker thread stops the HTML and DOCX files, but not the PDF files: native code goes on after the worker is terminated, blocks later PDF files, and its memory has no limit. A child process with a time limit and a limit on its total memory stops all four.

## Trial with an AI agent

Haiku in Claude Code answered 5 questions about one HTML article (Wikipedia, "Markdown") and one Vietnamese PDF, 3 runs for each file.

| File | Bytes | Correct answers | Input tokens for one run | Time |
|---|---|---|---|---|
| Article, HTML | 337,314 | 15 of 15 | 115,707 to 172,070 | 8 to 10 seconds |
| Article, Markdown | 61,822 | 15 of 15 | 64,793 | 3 to 4 seconds |
| Report, PDF | 73,071 | 15 of 15 | 61,977 | 4 to 5 seconds |
| Report, Markdown | 9,221 | 15 of 15 | 39,477 | 3 seconds |

The tokens include the agent's own instructions. The Markdown was made before the run; sending the file is not in the time.

### The whole task, with and without the tool

Here the agent did the whole task itself: with the tool it read the guide and called the API. Without the tool it could write and run its own scripts. 3 runs for each row; the numbers are medians, with the lowest and highest time in brackets. The API ran on the same machine and needed 0.1 to 0.3 seconds for one file, so there is no network time in the numbers.

| Task | Time without | Time with | Input tokens without | Input tokens with | Output tokens without | Output tokens with |
|---|---|---|---|---|---|---|
| Convert the HTML article | 125 s (98 to 184) | 11 s (8 to 12) | 740,930 | 126,796 | 24,629 | 1,609 |
| Convert a DOCX report | 13 s (13 to 25) | 7 s (7 to 8) | 133,365 | 97,990 | 2,407 | 1,048 |
| Convert the PDF report | 21 s (20 to 70) | 13 s (8 to 26) | 116,768 | 131,971 | 5,870 | 2,129 |
| Answer 5 questions about the article | 12 s (9 to 18) | 12 s (11 to 13) | 197,966 | 169,124 | 1,994 | 1,908 |

Every conversion kept the text and the structure that was checked. One answer of the 30 was wrong, in a run without the tool.

The first guide told the agent to check the document for confidential content. For the PDF, the agent then wrote its own PDF decoder before it called the tool: 20 seconds (15 to 52) and 226,221 input tokens. The guide now says not to decode a file for this check.
