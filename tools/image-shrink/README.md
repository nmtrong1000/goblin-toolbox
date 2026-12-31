# Image Shrink

Belongs to the **Image Tools** vault. The tool makes one image smaller: fewer pixels, fewer bytes and no private metadata.

## Functional requirements

- **Input:** one PNG, JPEG or WebP image, at most 4,400,000 bytes, 50,000,000 pixels and 65,535 pixels for one side. A JPEG can have at most 30 scans; a normal one has 10 to 18. Animated images (WebP and PNG) are refused.
- **Longest edge:** `maxEdge`, 64–4096 pixels, default 1568. The image keeps its shape and is never made larger. 1568 is the longest edge that Claude's standard image tier keeps before it scales an image down.
- **Format:** `keep` (default), `jpeg`, `webp` or `png`. **Quality:** 1–100, default 80, for JPEG and WebP only.
- **Result:** no metadata (EXIF, GPS, comments, color profile); only the print density of a PNG can stay. The image is turned the right way up first, from its EXIF orientation. Colors are converted to sRGB. Transparent parts become white in a JPEG.
- **Checks before upload:** the UI refuses a file above the size limit, and a file whose first bytes are not a PNG, JPEG or WebP signature, whatever its name says. It shows the reason and sends nothing.
- **Preview:** both images with their size in pixels and bytes, and the change in percent.
- **Run:** a dropped image is shrunk at once. After an option change the image is sent again by itself, at once for the format, and for a number after Enter, after leaving the field or 1.5 seconds after the last key. Until the new result is there, the last one stays and cannot be downloaded. After an error, **Try again** sends it again.
- **Bytes:** an image that is already small or strongly compressed can come out with more bytes. The API still returns it, and the UI shows the change in percent with a hint what to change.
- **Download:** the original name with `-small` before the extension, e.g. `photo-small.jpg`. The extension changes only when it does not fit the new format.
- **API:** `POST /api/tools/image-shrink` takes the image file as the request body and the options in the query string, and returns the new image. No authentication; the shared rate limit applies.

## Non-functional requirements

- **Limits:** the result is at most 4,400,000 bytes, which keeps the response under Vercel's 4.5 MB limit; a larger one gets `413` `OUTPUT_TOO_LARGE`.
- **Early checks:** a `content-length` above the limit is refused before the body is read. The type and the number of pixels are read from the file's header before the image is decoded.
- **Privacy:** the server works on the image in memory and returns it. It writes nothing to storage or disk, keeps no image between requests and logs only formats, sizes, duration and outcome.

## Operations

How to deploy, set variables and read logs is in [docs/DEPLOY_RUNBOOK.md](../../docs/DEPLOY_RUNBOOK.md). This tool adds:

- Function settings: `maxDuration` 30 seconds; no bundled files.
- Environment variables: none.
- Cron jobs: none.

## API examples

```sh
curl -sS --fail -H 'content-type: application/octet-stream' \
  --data-binary @photo.jpg -o photo-small.webp \
  "$BASE_URL/api/tools/image-shrink?maxEdge=1000&format=webp&quality=60"
```

Errors use `{ "code", "message" }`; a `429` also has the header `Retry-After` and the field `retryAfterSeconds`: wait that many seconds, then send the request again.

## Design

| Document | Content |
|---|---|
| [TECH_STACK.md](docs/TECH_STACK.md) | The image library, encoder settings and what was measured |
| [openapi.yaml](docs/openapi.yaml) | API contract |
| [AGENT_GUIDE.md](docs/AGENT_GUIDE.md) | How AI agents call the API |
