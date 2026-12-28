# Image Shrink

Takes one PNG, JPEG or WebP image and returns a smaller one: fewer pixels and bytes, no EXIF or GPS data. Use it for an image too heavy to attach or publish, or to remove location and camera data.

## When to use

- A 4000 × 3000 photo becomes 1568 × 1176 with the default options.
- A large image stays in your context for 20 turns or more. For one look, read the original: this call costs more tokens.
- Not supported: animation, GIF, AVIF, SVG, cropping, manual rotation, several images per call.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/image-shrink`. The body is the image file itself, not JSON. Send `content-type: application/octet-stream`: without it, `curl` marks the body as a form, and Vercel may answer `400` `BAD_REQUEST`. Query options, all optional:

| Option | Values | Default |
|---|---|---|
| `maxEdge` | 64-4096, the largest width or height in pixels | `1568` |
| `format` | `keep`, `jpeg`, `webp`, `png` | `keep` |
| `quality` | 1-100, only for JPEG and WebP | `80` |

An image is never scaled up. Unknown options are rejected. For a screenshot, `webp` is usually smallest. In `jpeg`, transparency becomes white.

Contract: https://goblin-toolbox.vercel.app/contracts/image-shrink.yaml

## Run

Check Privacy first. Replace `photo.jpg` and `photo-small.jpg`. Match the output extension to `format`.

With the skill's script:

`sh goblin.sh image-shrink 'photo-small.jpg' --file 'photo.jpg' --type application/octet-stream --query 'maxEdge=1568' --max-bytes 4400000`

Without the script:

```sh
(
out='photo-small.jpg'
for p in curl mktemp cat wc rm; do command -v $p >/dev/null || { echo "$p is not installed." >&2; exit 1; }; done
[ ! -e "$out" ] || { echo "$out already exists." >&2; exit 1; }
tmp=$(mktemp) || exit
type=$(curl -sS --fail-with-body --max-time 60 -H 'content-type: application/octet-stream' --data-binary @- -o "$tmp" -w '%{content_type}' 'https://goblin-toolbox.vercel.app/api/tools/image-shrink?maxEdge=1568' < 'photo.jpg')
code=$?
case "$code $type" in
  '0 image/'*) cat "$tmp" > "$out" && wc -c "$out"; code=$? ;;
  '0 '*) echo 'Stopped: the answer is not an image.' >&2; code=1 ;;
  22*) cat "$tmp" >&2 ;;
esac
rm -f "$tmp"
exit "$code"
)
```

## Check the result

- Exit code 0: saved. Otherwise read the message.
- `file 'photo-small.jpg'` shows the new width and height.
- If it is not smaller in bytes, use the original, unless the user wanted fewer pixels or no metadata.

## Errors

Errors are `{ "code", "message" }`.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the option in `message`, then send again |
| 400 | `INVALID_IMAGE` | Damaged, unusual or not PNG, JPEG or WebP: tell the user |
| 400 | `UNSUPPORTED_IMAGE` | The image is animated: tell the user |
| 404 | `NOT_FOUND` | Check the URL and use `POST` |
| 413 | `PAYLOAD_TOO_LARGE`, `IMAGE_TOO_LARGE` | Tell the user which limit was passed |
| 413 | `OUTPUT_TOO_LARGE` | Use a smaller `maxEdge`, or `format=webp` or `jpeg` |
| 429 | `RATE_LIMITED` | See the rules in /llms.txt |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

## Limits

- 4,400,000 bytes for the file and for the result.
- 50,000,000 pixels (width × height), and 65,535 pixels for one side.
- 30 scans in a JPEG (normal: 10 to 18).

## Privacy

- The whole image is sent to the server, with its metadata. The server works in memory, stores nothing and logs only formats, sizes, duration and outcome.
- If the image looks confidential (passwords, personal data, a contract, an ID card), explain these points and ask the user first. Send nothing before they agree.

## Example

A screenshot as WebP, at most 1000 pixels per side. For real work use Run.

```sh
[ ! -e 'screenshot-small.webp' ] && curl -sS --fail -H 'content-type: application/octet-stream' --data-binary @'screenshot.png' -o 'screenshot-small.webp' 'https://goblin-toolbox.vercel.app/api/tools/image-shrink?maxEdge=1000&format=webp&quality=60'
```
