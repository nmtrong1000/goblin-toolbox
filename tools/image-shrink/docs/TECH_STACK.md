# Image Shrink: tech stack

The tool adds one library, `sharp` 0.35 (Apache-2.0), which uses libvips. It reads and writes PNG, JPEG and WebP, applies the EXIF orientation and removes metadata by default. For a JPEG or WebP it can decode at a lower size, which saves time and memory. It has prebuilt Linux x64 and macOS files, so nothing is compiled during install.

## Settings and measurements

Measured on an Apple silicon Mac with one libvips thread, from a 4000 × 3000 image to 1568 pixels. A Vercel function has one slower CPU, so expect higher times there.

| Setting | Result for a photo | Choice |
|---|---|---|
| JPEG, normal encoder | 45 ms, 532 KB | yes |
| JPEG, mozjpeg | 199 ms, 495 KB | no: 4 times slower for 7% fewer bytes |
| WebP, effort 2 | 113 ms, 553 KB | yes |
| WebP, effort 4 (library default) | 168 ms, 536 KB | no: 49% slower for 3% fewer bytes |
| PNG, level 6 (library default) | 75 ms | yes |
| PNG, level 9 | 87 ms, not smaller | no |

- **Cache off:** libvips keeps decoded data for the next call. Every request has a different image, so this only holds memory, and an image must not stay in memory after the answer.
- **Limits from the header:** reading the header takes under 1 ms, so an image that is too large is refused before it is decoded.
- **Longest side 65,535 pixels:** this is the largest side of a JPEG. Without this limit, a PNG of 146 KB with 50,000,000 × 1 pixels needs 1.4 GB, and one with 1 × 50,000,000 pixels takes 14 seconds.
- **At most 30 scans in a JPEG:** a normal progressive JPEG has 10 to 18. Every scan costs about 33 ms at 50,000,000 pixels, and a cut-off file is decoded twice. Without this limit, a file of 494 KB with 2,647 scans takes 19 seconds, and 55 seconds when it is cut off. With 30 scans, the slowest file we found takes 2.8 seconds.
- **Two images at a time:** one image can need up to about 0.8 GB (the PNG in the table with EXIF rotation, `maxEdge=4096&format=webp`), and Node would run four at once (libuv's thread pool), more than the 2 GB of the function. The worst pair needed 1.6 GB. The other requests wait in order (`api/src/services/jobQueue.ts`). The queue has no maximum length: with many heavy requests in one instance, the last ones can reach the 30 seconds of `maxDuration`.

Peak memory of the whole process, one libvips thread:

| Image | 1 request | 4 requests at once |
|---|---|---|
| 4000 × 3000 JPEG, default options | 82 MB | 111 MB |
| 10,000 × 5,000 PNG, 16-bit with transparency, interlaced | 545 MB, 0.9 s | 1,066 MB, 2.3 s |
| 10,000 × 5,000 Ultra HDR JPEG, `maxEdge=4096` | 270 MB, 0.7 s | 510 MB, 2.0 s |

The whole API on the same Mac, over HTTP, with four libvips threads and files of 0.9–1.4 MB:

| Request | Time |
|---|---|
| 4000 × 3000 JPEG, default options | 60–120 ms |
| The same, `format=webp` | 170–350 ms |
| The same, `maxEdge=4096&format=webp` | 590–980 ms |
| 50,000,000 pixels, progressive JPEG or interlaced PNG | 290–630 ms |

## Watch out

- When libvips needs random access to an image above 100 MB decoded, it writes the image to a temporary file. This happens for an Ultra HDR JPEG, a WebP with an animation header, `stats()` and `sequentialRead: false`. An image must never reach the disk, so `VIPS_DISC_THRESHOLD` is `1g`, more than any image we accept. libvips reads it once, before the first image. `api/tests/privacy.test.ts` checks this.
- `sharp` gives the same kind of error for a damaged image and for its own failure. After an error the API decodes once more without the encoder: when that fails too, the answer is `INVALID_IMAGE`, otherwise it stays a `500`.
- `sharp` reads only the first frame of an animated PNG and does not report the others. The API looks for the `acTL` chunk itself.
- A cut-off image has a correct header. Only decoding finds the error, so `INVALID_IMAGE` can come from both steps.
