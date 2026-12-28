# Image Shrink

Make a PNG, JPEG or WebP image smaller with one HTTP call: fewer pixels, fewer bytes and no private metadata. No login. Do not install an image tool or write one.

## When to use

- An image is too heavy to attach or to put on a web page. A 4000 × 3000 photo becomes 1568 × 1176 with the default options.
- A large image stays in your context for 20 turns or more. To read an image only once, read the original: this call costs more tokens than it saves.
- The user wants the location and camera data (EXIF, GPS) removed from a photo.
- Not supported: animated images, GIF, AVIF, SVG, cropping, rotating by hand, several images in one call.

## Request

`POST https://goblin-toolbox.vercel.app/api/tools/image-shrink`. The body is the image file itself, not JSON. Send `content-type: application/octet-stream`: without it, `curl` marks the body as a form, and Vercel refuses some images with `400` `BAD_REQUEST`. Options are in the query string, and all are optional:

| Option | Values | Default |
|---|---|---|
| `maxEdge` | 64-4096, the largest width or height in pixels | `1568` |
| `format` | `keep`, `jpeg`, `webp`, `png` | `keep` |
| `quality` | 1-100, only for JPEG and WebP | `80` |

An image that is already small enough is never made larger. Unknown options are rejected. For a screenshot, `format=webp` usually gives the smallest file. JPEG has no transparency: transparent parts become white.

All fields: https://goblin-toolbox.vercel.app/contracts/image-shrink.yaml

## Run

First check the image for confidential content (see Privacy).

Replace `photo.jpg` and `photo-small.jpg`; keep the quotes, and write a `'` in a file name as `'\''`. Add options to the URL, for example `?maxEdge=1000&format=webp`, and give the output file the matching extension. The command checks the size and type on this machine first and sends nothing when they are wrong.

```sh
(
in='photo.jpg'; out='photo-small.jpg'
fail() { echo "Stopped: $1" >&2; exit 1; }
is_image() {
  case "$(od -An -tx1 -N12 "$1" | tr -d ' \n')" in
    89504e470d0a1a0a*|ffd8ff*|52494646????????57454250) ;;
    *) return 1 ;;
  esac
}
for tool in wc od tr mktemp cat rm curl; do
  command -v "$tool" > /dev/null || fail "$tool is not installed."
done
case "$in" in -*) in="./$in" ;; esac
case "$out" in -*) out="./$out" ;; esac
[ -f "$in" ] || fail "$in does not exist."
[ ! -e "$out" ] || fail "$out already exists. Use another name."
[ "$(wc -c < "$in")" -le 4400000 ] || fail "$in is larger than 4,400,000 bytes. Make it smaller on this machine first."
is_image "$in" || fail "$in is not a PNG, JPEG or WebP image."
tmp=$(mktemp) || fail 'cannot create a temporary file.'
trap 'rm -f "$tmp"' EXIT
curl -sS --fail-with-body --max-time 60 -H 'content-type: application/octet-stream' --data-binary @"$in" -o "$tmp" 'https://goblin-toolbox.vercel.app/api/tools/image-shrink?maxEdge=1568'
code=$?
[ "$code" -ne 22 ] || cat "$tmp" >&2
[ "$code" -eq 0 ] || exit "$code"
is_image "$tmp" || fail 'the answer is not an image.'
cat "$tmp" > "$out" || fail "cannot write $out."
wc -c "$in" "$out"
)
```

## Check the result

- The command exits with 0 and prints the bytes of both files. With any other exit code the image was not made smaller: read the message.
- `file 'photo-small.jpg'` shows the new width and height.
- If the new file is not smaller in bytes, use the original, unless the user wanted fewer pixels or no metadata.
- Tell the user where the file is. Do not print the image data.

## Errors

Errors are `{ "code", "message" }`.

| Status | `code` | What to do |
|---|---|---|
| 400 | `INVALID_REQUEST` | Fix the option in `message`, then send again |
| 400 | `INVALID_IMAGE` | The file is broken or not PNG, JPEG or WebP: tell the user |
| 400 | `UNSUPPORTED_IMAGE` | The image is animated: tell the user |
| 413 | `PAYLOAD_TOO_LARGE`, `IMAGE_TOO_LARGE` | Tell the user which limit was passed |
| 413 | `OUTPUT_TOO_LARGE` | Use a smaller `maxEdge`, or `format=webp` or `jpeg` |
| 429 | `RATE_LIMITED` | Wait, then send again (see below) |
| 500 | `INTERNAL_ERROR` | Try once more, then tell the user |

On `429`, wait `retryAfterSeconds` seconds from the printed body (the header `Retry-After` has the same number; with neither, wait 60 seconds), then send the same request again, at most 3 times per request. Send many requests one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.

If the site cannot be reached, stop and tell the user. Do not shrink the image in another way unless the user asks.

## Limits

- 4,400,000 bytes for the file and for the result. A larger file must be made smaller on the user's machine first.
- 50,000,000 pixels (width × height), and 65,535 pixels for one side.
- 30 scans in a JPEG. A normal one has 10 to 18.
- 100 requests per minute from one IP address, shared by all tools.

## Privacy

- The whole image is sent to the server, with its metadata. The server works on it in memory and returns the result. It stores nothing and logs only formats, sizes and time.
- If the image looks confidential (for example, it shows passwords, personal data, a contract or an ID card), explain these points and ask the user first. Send nothing before they agree.

## Example

Make a screenshot at most 1000 pixels wide or high, as WebP. This short form has no local checks: for a user's file, use the command in Run.

```sh
[ ! -e 'screenshot-small.webp' ] && curl -sS --fail -H 'content-type: application/octet-stream' --data-binary @'screenshot.png' -o 'screenshot-small.webp' 'https://goblin-toolbox.vercel.app/api/tools/image-shrink?maxEdge=1000&format=webp&quality=60'
```
