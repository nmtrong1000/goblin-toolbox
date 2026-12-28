# Phase 17: Build tool Image Shrink

**Goal:** a user or an AI agent sends one image and gets a smaller one with the same content: fewer pixels, fewer bytes and no private metadata. The tool is in the Developer Tools vault and has an agent guide.

**Complexity:** medium. New tool (UI, API, shared options), one new dependency (`sharp`), and shared code for file uploads in `packages/server-kit` and `packages/ui-kit`.

## Requirements

The tool's requirements are in [tools/image-shrink/README.md](../../tools/image-shrink/README.md). Shared parts of this phase:

- **Binary body:** a route in `createApp()` can take a file as the request body, with its own size limit. A too large file is refused before it is read.
- **File upload in the UI:** `postFile` sends a file and maps errors like `postJson`. A `413` keeps the `code` that the API sent. `FileDropZone` is the drop area and file picker for every tool.
- **Agent guide:** the example may be a command that sends a file, not only a JSON body.
- **Out of scope:** cropping, rotating by hand, several images in one request, GIF, AVIF, SVG, animated images.

## Tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| S1 | server-kit binary body; ui-kit `postFile`, `413` codes, `formatBytes`, `FileDropZone` | — | [x] |
| S2 | Scaffold, vault entry, options and image signature check in `shared/` | — | [x] |
| S3 | API: checks, shrinking, errors, log line | S1, S2 | [x] |
| S4 | UI: drop, options, both images, download, `en` and `vi` | S1, S2 | [x] |
| S5 | Agent guide and its test, `openapi.yaml`, docs | S3 | [x] |
| S6 | Speed and memory of the API; agent test with a large and a small image | S3 | [x] |

## Test

- Automated: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:ui`, `pnpm build`.
- A 4000 × 3000 JPEG with GPS data becomes 1568 × 1176 without EXIF; an 800 × 600 PNG keeps its size; a rotated photo comes out upright.
- Limits: 4,400,000 bytes pass and 4,400,001 do not, in the UI and in the API; 50,000,000 pixels pass and 10,000 × 5,001 do not; a side of 65,535 pixels passes and 65,536 does not.
- The commands in the agent guide run against the local API, also with a 6 MB file, a text file and each needed program missing.
- Manual: Haiku answers the same 5 questions about a 4000 × 3000 screenshot and its small version, 3 runs each.
- After the pull request is open: the tool on the Vercel preview deployment, because `sharp` uses a native Linux library.

## Verification

On the local stack (2026-12-27):

- **Agent test, reading:** Haiku (5 runs) and Opus (3 runs) answered 5 questions about a 4000 × 3000 screenshot. All answers were correct with the original and with the 1568 × 1176 version. The small image saves about 2,430 input tokens in every turn. Reading the guide and calling the API costs about 47,000 to 48,000 more input tokens and 5 to 6 seconds, so the tool does not pay off for an image that is read once. The guide says this.
- **Agent test, making a smaller photo without GPS:** with the tool, Haiku needed 22 seconds instead of 38 and 42% fewer input tokens. Opus needed 16 seconds instead of 21, with the same input tokens.
- **Speed and memory:** in [TECH_STACK.md](../../tools/image-shrink/docs/TECH_STACK.md).

On the preview deployment and on production (2026-12-28). [PR #10](https://github.com/nmtrong1000/goblin-toolbox/pull/10) was merged as `80785ce`, the content type fix ([PR #14](https://github.com/nmtrong1000/goblin-toolbox/pull/14)) as `a96482a`.

- **`sharp` in a Vercel function:** a 4000 × 3000 JPEG with a GPS position gave 1568 × 1176 without EXIF data, and a rotated photo came out upright, on both. Each took 1.3 to 2.3 seconds, with the upload.
- **WebP and errors (preview):** `format=webp` works. Too many pixels and a file that is too large got `413`; a file that is not an image and a wrong option got `400`.
- **Rate limit (production):** of 105 requests, 100 were accepted and 5 got `429`.
- **Commands of the guide (production):** both work with an image that Vercel refused before the content type fix.

## Decisions

- Raw file as the body (PLANNING, user): one `curl` command, the whole 4.4 MB can be used, and a heavy file is refused from `content-length` alone.
- Result above 4,400,000 bytes (PLANNING, user): `413` `OUTPUT_TOO_LARGE`, the same code and limit as Mock Data.
- `packages/ui-kit` (PLANNING, user): `formatBytes` moves there from Mock Data. `FileDropZone` is new there, with one contract agreed with phase 18 (Document to Markdown), which uses the same files.
- Own body reader (PLANNING): `express.raw` reads the rest of a too large body before it answers, so it cannot refuse a file early.
- Encoder settings (PLANNING): chosen from measurements, see [TECH_STACK.md](../../tools/image-shrink/docs/TECH_STACK.md).
- Number field and image figure (HUMAN REVIEW, user): they stay in the tool for now. Mock Data and Markdown to PDF have similar number fields, so one shared field is a separate change.
- Limits against small files that need too much time or memory (REVIEW, accepted by the user): a side longer than 65,535 pixels is `IMAGE_TOO_LARGE`, more than 30 JPEG scans is `INVALID_IMAGE`, and two images at a time are decoded in one instance.
- Content type in the commands (after the deployment): the commands of the guide sent the image as a form, the default of `curl --data-binary`. On production, Vercel answered some images with `400` `BAD_REQUEST` before the function ran. The commands now send `application/octet-stream`. The UI always sent the image type.
- No upload on every option change (PLANNING): each run sends up to 4.4 MB and counts toward the rate limit.
