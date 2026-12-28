# Phase 19: An AI agent finishes a tool task with fewer tokens and steps

**Goal:** for the same task, an agent with the skill gives the same correct result as before, with fewer turns and fewer tokens. The guides have no wrong or old statement.

**Complexity:** medium. No API change. New rules for the agent guides, shared rules in `/llms.txt`, a script in the skill, all 7 guides rewritten, and a trial, outside the repo, that measures the result before the merge.

## Requirements

Earlier trials showed that an agent with a tool often pays more than an agent that works alone: OpenAPI Slicer 76,978 tokens with the tool and 69,680 without ([P16](./P16_OPENAPI_SLICER.md)), Validator about 68,200 and 66,500 ([P14](./P14_VALIDATOR.md)), Image Shrink about 47,000 more input tokens ([P17](./P17_IMAGE_SHRINK.md)).

- **R1:** a fixed trial measures each of the 7 tools before any text changes: Haiku in Claude Code with the skill, 3 runs, on production. The tasks and pass rules are kept by the owner, outside the repo (owner, 2026-12-29: the trial only decides whether this change is merged).
- **R2:** every field, default, limit, status and `code` in a guide matches its `openapi.yaml` and the code.
- **R3:** a guide holds only what an agent cannot know or guess, and is at most 4,000 bytes (before: 6,000).
- **R4:** the `429` rule, the rate limit, "site cannot be reached" and "do not print a whole document" are written once, in `/llms.txt`. One exception (owner, 2026-12-29): the skill also has "site cannot be reached", because `/llms.txt` is on the site and cannot be read when the site is down.
- **R5:** the skill starts only when the user names Goblin Toolbox, Goblin Box or goblin-toolbox.vercel.app. Its `description` names no single tool.
- **R6:** each tool line in `/llms.txt` says what goes in, what comes out and when to use the tool. The website text does not change.
- **R7 (step A):** the skill tells the agent to read the list and the guide with as few commands as possible.
- **R8:** `TOOL_CONTRACT.md`, `agentGuideRules.ts` and `pnpm new-tool` follow the new rules.
- **R9:** the trial runs again with step A only, and with steps A and B: 63 runs in total. A tool whose new guide gives fewer correct runs than its baseline keeps the old guide. The script stays only when, for every tool, it gives no fewer correct runs than step A alone, and a lower median of total tokens for at least 4 of the 7 tools.
- **R10 (step B):** the skill carries one generic script that checks the input, sends the request, waits on `429`, saves the result and prints one line.
- **Unchanged:** the APIs, the Privacy rule, each tool's `api/tests/agentGuide.test.ts`, and the use of every tool by an agent that has only the site URL.
- **Out of scope:** API error messages that say what to do next, an MCP server, translated guides.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| S0 | Baseline of 21 runs, measured with a local trial script that is not in the repo | — | [x] |
| S1 | Guide rules, shared rules and tool lines in `/llms.txt`, `pnpm new-tool`, `TOOL_CONTRACT.md` | — | [x] |
| S2 | `skills/goblin-toolbox/scripts/goblin.sh` and its tests | — | [x] |
| S3 | Review and rewrite the 7 guides | S1, S2 | [x] |
| S4 | Skill text, plugin version `0.3.0`, docs | S2 | [x] |
| S5 | Trial with step A and with steps A and B on production; apply R9 | S0, deploy | [ ] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- `host/tests/agentGuideRules.test.ts`: a guide of 4,000 bytes passes and 4,001 fails; a guide with `Retry-After` or `retryAfterSeconds` fails; the text before `## When to use` is one paragraph of at most 400 bytes; the Errors section has the `RATE_LIMITED` row; a tool's slug is its English title in lower case with `-`; a tool line has no words about the website UI; the `pnpm new-tool` guide passes; `/llms.txt` has the four shared rules before the tool list; no guide or skill repeats the `429` rule; the skill `description` has the three names and no tool title.
- `host/tests/skillScript.test.ts`: the script against a local server (saved file and one line; output exists; input missing or too large; `curl` missing; `429` with `Retry-After`; always `429`; a tool it has never seen; a download link; text that is not UTF-8; a `Retry-After` above 120 seconds; control characters in an answer), the script command of every guide, and against the real Validator and Image Shrink APIs.
- Each tool's `api/tests/agentGuide.test.ts` sends the example of the new guide.
- Manual, on production: the trial of R1 and R9, an agent without the skill, a confidential document, and a task that does not name Goblin Toolbox.

## Verification

Locally (2026-12-29), on `phase/p19`:

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`: pass. `pnpm test`: 1,256 passed, 1 skipped. `pnpm build`: pass, `llms.txt` lists 7 guides. `pnpm test:ui`: 68 passed.
- The script command of each guide ran against the tool's local API and saved a correct result. Markdown to PDF ran with a fake Blob store. Linux was not tested: the script ran with macOS `/bin/sh` and with `dash`.

Guide sizes in bytes:

| Tool | Before | After |
|---|---|---|
| Markdown to PDF | 5,639 | 4,000 |
| Document to Markdown | 4,642 | 3,979 |
| Mock Data | 5,794 | 3,998 |
| OpenAPI Slicer | 5,698 | 3,993 |
| Validator | 5,680 | 3,992 |
| Screenshot | 4,885 | 3,994 |
| Image Shrink | 5,683 | 3,983 |

Statements fixed by the review against the API (R2):

| Tool | Old | New |
|---|---|---|
| 6 of 7 | No row for `404 NOT_FOUND` (all but Screenshot, whose contract does not list it) or `413 PAYLOAD_TOO_LARGE` (Screenshot) | The row is added |
| Document to Markdown | "At most 30 seconds for one conversion." | "…including the wait for other conversions." |
| Document to Markdown | Nothing about what HTML loses | Navigation, scripts and hidden elements of HTML are left out |
| Validator | "Not supported: … schemas at a URL" | A `$ref` to another file or URL is not loaded: OpenAPI skips it, a schema gives `INVALID_SCHEMA` |
| Image Shrink | "logs only formats, sizes and time" | "logs only formats, sizes, duration and outcome" |
| Image Shrink | `INVALID_IMAGE`: "The file is broken or not PNG, JPEG or WebP" | "Damaged, unusual or not PNG, JPEG or WebP" |
| Image Shrink | "An image that is already small enough is never made larger" | "An image is never scaled up" (the byte size can grow) |
| OpenAPI Slicer | `OUTPUT_TOO_LARGE`: "Choose fewer operations" | `/slice`: fewer operations; `output: "json"` when the message names YAML. `/list`: tell the user |
| Mock Data | `start` is optional | "optional `start`, default 1" |
| Mock Data | No limits for `enum`, `constant`, `integer`, `decimal`, the request size | `enum` strings 1-255 characters, `constant` at most 255, `integer` 32-bit, `decimal` ±1e9, request 4.49 MB |
| Markdown to PDF | Nothing about `data:` images, the margin sizes, `customMargins` | `data:` images are dropped with no error; presets are 10, 20 and 25 mm; `customMargins` replaces `margin`; page numbers need about 10 mm at the bottom |
| Screenshot | "`false`: the page was still loading after 15 seconds" | "…or over 100 MB" |
| Screenshot | "One request can take up to 60 seconds." | "A capture that takes over 50 seconds fails with 502." |
| Screenshot | A long page is "refused with 413 … on `mobile` after about 5,300 CSS pixels" | "Sides over 16,000 pixels are cut off (on `mobile`: after about 5,300 CSS pixels)." |

Differences between a contract and its code, fixed in the contract (owner, 2026-12-29; the code does not change):

- Image Shrink: the `400` text now says "a JPEG with more than 30 scans, or an image with more than 4 color channels", as the code checks.
- Screenshot: `x-page-ready` is also `false` when the page loaded more than 100 MB.
- OpenAPI Slicer: the `spec` length is counted as JavaScript counts it. `API_CONVENTIONS.md` now says this for every `maxLength`.

Found by the first trial run: Claude Code asks for approval before it runs the multi-line `curl` command of the old Document to Markdown guide ("Quoted text in this command can't be checked before it runs"). A session with nobody to approve refuses it, and the agent then writes its own command.

Baseline (R1), 2026-12-29, on production with the guides and the skill of commit `be2cda8`: Haiku (`claude-haiku-5-5`) in Claude Code 2.1.358, 3 runs per tool. All 21 runs are correct. `input` is all input tokens (uncached, cache write and cache read). The agent ran in the sandbox of Claude Code with Bash allowed; without that, Claude Code refuses the multi-line `curl` command of the old guides and the run fails.

| task | run | correct | turns | tool calls | input | uncached | cache write | cache read | output | seconds | site | API | denied | model |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| markdown-to-pdf | 1 | yes | 7 | 6 | 194979 | 14 | 18154 | 176811 | 2710 | 27 | yes | yes | 0 | claude-haiku-5-5 |
| markdown-to-pdf | 2 | yes | 7 | 6 | 195605 | 14 | 18331 | 177260 | 2812 | 20 | yes | yes | 0 | claude-haiku-5-5 |
| markdown-to-pdf | 3 | yes | 6 | 6 | 168552 | 12 | 18607 | 149933 | 2815 | 21 | yes | yes | 0 | claude-haiku-5-5 |
| document-to-markdown | 1 | yes | 5 | 5 | 135913 | 10 | 16770 | 119133 | 1497 | 14 | yes | yes | 0 | claude-haiku-5-5 |
| document-to-markdown | 2 | yes | 6 | 5 | 161453 | 12 | 16922 | 144519 | 1751 | 16 | yes | yes | 0 | claude-haiku-5-5 |
| document-to-markdown | 3 | yes | 7 | 6 | 191276 | 14 | 16489 | 174773 | 1395 | 14 | yes | yes | 0 | claude-haiku-5-5 |
| mock-data | 1 | yes | 8 | 8 | 232292 | 16 | 19328 | 212948 | 3064 | 22 | yes | yes | 0 | claude-haiku-5-5 |
| mock-data | 2 | yes | 8 | 8 | 231984 | 16 | 19645 | 212323 | 3423 | 24 | yes | yes | 0 | claude-haiku-5-5 |
| mock-data | 3 | yes | 7 | 7 | 199721 | 14 | 18845 | 180862 | 2602 | 20 | yes | yes | 0 | claude-haiku-5-5 |
| openapi-slicer | 1 | yes | 9 | 8 | 275570 | 18 | 22484 | 253068 | 3087 | 26 | yes | yes | 0 | claude-haiku-5-5 |
| openapi-slicer | 2 | yes | 9 | 8 | 267975 | 18 | 22740 | 245217 | 3057 | 22 | yes | yes | 0 | claude-haiku-5-5 |
| openapi-slicer | 3 | yes | 9 | 8 | 261495 | 18 | 20262 | 241215 | 3068 | 22 | yes | yes | 0 | claude-haiku-5-5 |
| validator | 1 | yes | 7 | 8 | 197270 | 14 | 18009 | 179247 | 2158 | 18 | yes | yes | 0 | claude-haiku-5-5 |
| validator | 2 | yes | 8 | 8 | 231227 | 16 | 18872 | 212339 | 2706 | 19 | yes | yes | 0 | claude-haiku-5-5 |
| validator | 3 | yes | 9 | 8 | 257239 | 18 | 18880 | 238341 | 2680 | 19 | yes | yes | 0 | claude-haiku-5-5 |
| screenshot | 1 | yes | 11 | 10 | 313696 | 22 | 20123 | 293551 | 3320 | 29 | yes | yes | 1 | claude-haiku-5-5 |
| screenshot | 2 | yes | 8 | 7 | 224609 | 16 | 18915 | 205678 | 2252 | 17 | yes | yes | 0 | claude-haiku-5-5 |
| screenshot | 3 | yes | 10 | 9 | 280549 | 20 | 19576 | 260953 | 2915 | 23 | yes | yes | 1 | claude-haiku-5-5 |
| image-shrink | 1 | yes | 7 | 6 | 193596 | 14 | 17760 | 175822 | 2171 | 19 | yes | yes | 0 | claude-haiku-5-5 |
| image-shrink | 2 | yes | 6 | 5 | 165089 | 12 | 17530 | 147547 | 2095 | 16 | yes | yes | 0 | claude-haiku-5-5 |
| image-shrink | 3 | yes | 6 | 5 | 164307 | 12 | 17497 | 146798 | 1872 | 13 | yes | yes | 0 | claude-haiku-5-5 |

Per tool:

| task | correct runs | median total tokens (correct runs only) | median turns (correct runs only) | runs with a denied call |
| --- | --- | --- | --- | --- |
| markdown-to-pdf | 3/3 | 197689 | 7 | 0 |
| document-to-markdown | 3/3 | 163204 | 6 | 0 |
| mock-data | 3/3 | 235356 | 8 | 0 |
| openapi-slicer | 3/3 | 271032 | 9 | 0 |
| validator | 3/3 | 233933 | 8 | 0 |
| screenshot | 3/3 | 283464 | 10 | 2 |
| image-shrink | 3/3 | 167184 | 6 | 0 |

Cost of each turn, markdown-to-pdf (run 1, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox | 24821 | 105 |
| 2 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/llms.txt - | 25589 | 194 |
| 3 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/mar | 25930 | 237 |
| 4 | Read <run folder> | 28728 | 159 |
| 5 | Bash tmp=$(mktemp -d) && iconv -f utf-8 -t utf-8 'notes.md' > /de | 29017 | 780 |
| 6 | Bash tmp="$TMPDIR/goblin-$" && mkdir -p "$tmp" && iconv -f utf-8 | 29945 | 924 |
| 7 | text | 30949 | 311 |

Cost of each turn, document-to-markdown (run 2, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox | 24814 | 151 |
| 2 | Bash ls -la && curl -sS --fail https://goblin-toolbox.vercel.app/ | 25660 | 216 |
| 3 | Bash cat "$TMPDIR/llms.txt" | 26064 | 98 |
| 4 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/doc | 26589 | 181 |
| 5 | Bash type='text/html' && tmp=$(mktemp) && if curl -sS --fail-with | 28609 | 926 |
| 6 | text | 29717 | 179 |

Cost of each turn, mock-data (run 1, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox; Bash ls -la "$PWD" && find "$PWD" -maxdepth 3 -name "tables.txt" | 24816 | 288 |
| 2 | Bash mkdir -p "$TMPDIR/gt" && curl -sS --fail https://goblin-tool | 26071 | 272 |
| 3 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/moc | 26770 | 156 |
| 4 | Bash cat > "$TMPDIR/gt/request.json" <<'EOF' { "schema": { "table | 29380 | 864 |
| 5 | Bash echo "TMPDIR=$TMPDIR"; t=$(mktemp -d); echo "tmp=$t"; ls -ld | 30315 | 357 |
| 6 | Bash req="$TMPDIR/gt/request.json" out="$PWD/users.json"; resp="$ | 31061 | 664 |
| 7 | Bash jq 'map_values(length)' users.json && jq '.users \| length, ( | 31756 | 220 |
| 8 | text | 32123 | 243 |

Cost of each turn, openapi-slicer (run 2, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox | 24835 | 89 |
| 2 | Bash ls -la && curl -sS --fail https://goblin-toolbox.vercel.app/ | 25587 | 212 |
| 3 | Bash cat "$TMPDIR/llms.txt" | 25991 | 99 |
| 4 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/ope | 26517 | 185 |
| 5 | Read <run folder> | 29078 | 179 |
| 6 | Bash tmp=$(mktemp -d) && iconv -f utf-8 -t utf-8 'openapi.yaml' > | 32596 | 554 |
| 7 | Bash echo "$TMPDIR" && tmp="$TMPDIR/oas-$" && mkdir -p "$tmp" && | 33249 | 777 |
| 8 | Bash tmp="$TMPDIR/oas-$" && mkdir -p "$tmp" && jq -n --rawfile s | 34587 | 670 |
| 9 | text | 35535 | 292 |

Cost of each turn, validator (run 2, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox | 24856 | 91 |
| 2 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/llms.txt; Bash cd "<run folder> | 25610 | 277 |
| 3 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/val | 26827 | 126 |
| 4 | Bash cd "<run folder> | 29284 | 912 |
| 5 | Bash cd "<run folder> | 30366 | 620 |
| 6 | Write <run folder> | 31086 | 333 |
| 7 | Bash rm -rf /tmp/claude-501/gbt-validator | 31531 | 97 |
| 8 | text | 31667 | 250 |

Cost of each turn, screenshot (run 3, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox | 24823 | 153 |
| 2 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/llms.txt - | 25669 | 196 |
| 3 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/scr | 25959 | 158 |
| 4 | Read <temp> | 26170 | 124 |
| 5 | Bash cat "$TMPDIR/goblin-screenshot.md" | 26478 | 303 |
| 6 | Bash req="$TMPDIR/goblin-request.json"; printf '%s\n' '{"url":"ht | 28745 | 562 |
| 7 | Bash echo "TMPDIR=$TMPDIR"; echo "PWD=$PWD"; d=$(mktemp -d) && ec | 29441 | 370 |
| 8 | Bash set -u; work="$PWD/.goblin-tmp"; mkdir -p "$work" && req="$w | 30041 | 585 |
| 9 | Read <run folder> | 30852 | 142 |
| 10 | text | 32371 | 322 |

Cost of each turn, image-shrink (run 2, median cost of the correct runs):

| turn | did | input | output |
| --- | --- | --- | --- |
| 1 | Skill baseline-skill:goblin-toolbox | 24833 | 142 |
| 2 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/llms.txt | 25680 | 112 |
| 3 | Bash curl -sS --fail https://goblin-toolbox.vercel.app/agents/ima | 26219 | 113 |
| 4 | Bash ls -la photo.png && file photo.png && wc -c < photo.png && l | 28720 | 481 |
| 5 | Bash ( in='photo.png'; out='photo-small.png' fail() { echo "Stopp | 29312 | 919 |
| 6 | text | 30325 | 328 |

The trial with the new guides on production (R9): not run yet.

## Decisions

- The text of a tool's line in `/llms.txt` is the first paragraph of its guide, so there is one source and no new manifest field.
- The 8 sections of a guide stay. Only the size limit and the place of the shared rules change.
- The script needs only a POSIX shell, `curl` and POSIX programs (`awk`, `sed`, `wc`, `mktemp`, `sleep`, `cat`, `rm`, `mv`), not `jq`. It knows nothing about one tool: the guide gives the exact arguments.
- The `Run` section has the script command first, then a short `curl` command for an agent without the skill. The short command drops some local checks of the old guides (UTF-8 with `iconv`, the image type). For a wrong image type or size the API answers with its own error. For text that is not UTF-8 it does not: the script stops such a file when `iconv` is installed, and the short `curl` command sends it with broken characters.
- To fit 4,000 bytes, the Mock Data guide leaves out four schema rules that the API rejects with a `422` that names the table or column: a `unique` foreign key allows one child per parent; a `unique` column needs enough distinct values; `min` not above `max` and `from` not after `to`; a required foreign key cannot point at a table with no rows.
- The script waits at most 120 seconds per `429`, also when `Retry-After` asks for more, so that one command ends within about 6 minutes. `/llms.txt` still tells an agent without the script to wait the full time.
- The trial runs the agent in the OS sandbox of Claude Code, not with `--dangerously-skip-permissions`, because the agent follows text that it downloads.
