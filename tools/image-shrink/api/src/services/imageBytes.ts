/*
 * Checks on the raw file for what sharp does not report.
 * - Animated PNG: sharp reads only the first frame. The animation chunk (acTL) counts only before
 *   the image data (IDAT). Every step moves at least one chunk frame ahead, so a wrong length in the
 *   file cannot loop.
 * - JPEG scans: every scan goes over the whole image again, so a small file with many scans keeps the
 *   CPU busy for seconds. A normal progressive JPEG has 10 to 18. The walk follows libjpeg: it skips
 *   a segment by its length, so a thumbnail in the metadata does not count, and stops at the end
 *   marker. Reserved markers have no length: trusting one would let a file hide its scans.
 */
const pngSignatureBytes = 8;
const pngChunkFrameBytes = 12;
const maxJpegScans = 30;

export function isAnimatedPng(png: Buffer): boolean {
  let offset = pngSignatureBytes;
  while (offset + pngChunkFrameBytes <= png.length) {
    const type = png.toString('latin1', offset + 4, offset + 8);
    if (type === 'acTL') return png.readUInt32BE(offset + 8) > 1;
    if (type === 'IDAT') return false;
    offset += pngChunkFrameBytes + png.readUInt32BE(offset);
  }
  return false;
}

export function hasTooManyScans(jpeg: Buffer): boolean {
  let scans = 0;
  let offset = jpeg.indexOf(0xff);
  while (offset !== -1 && offset + 3 < jpeg.length) {
    const marker = jpeg[offset + 1];
    if (marker === 0xd9) return false;
    if (marker === 0xda) scans += 1;
    if (scans > maxJpegScans) return true;
    const standalone = marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8);
    if (marker === 0xff) offset += 1;
    else offset += standalone ? 2 : 2 + jpeg.readUInt16BE(offset + 2);
    offset = jpeg.indexOf(0xff, offset);
  }
  return false;
}
