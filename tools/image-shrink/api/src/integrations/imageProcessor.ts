/*
 * - The cache is off because it would keep decoded user images in memory between requests.
 * - The caller checks the pixels from the header, so sharp's own limit is off.
 * - Some files need random access while they are decoded, e.g. an Ultra HDR JPEG. libvips writes such
 *   an image to a temporary file when it is above 100 MB, and images must never reach the disk. The
 *   largest image we accept is under 1 GB decoded. libvips reads VIPS_DISC_THRESHOLD only once, so it
 *   is set before the first image.
 * - sharp gives the same kind of error for a damaged image and for its own failure. After an error
 *   the image is decoded once more without the encoder: only when that fails too is the image at
 *   fault.
 */
import sharp, { type Sharp } from 'sharp';
import type { ImageType } from '@goblin/tool-image-shrink-shared/imageType';

process.env.VIPS_DISC_THRESHOLD = '1g';
sharp.cache(false);

const open = (input: Buffer) => sharp(input, { limitInputPixels: false });

export async function readHeader(input: Buffer) {
  try {
    const { format, width, height, channels, pages = 1 } = await open(input).metadata();
    return { format, width, height, channels, animated: pages > 1 };
  } catch {
    return undefined;
  }
}

export async function resizeImage(
  input: Buffer,
  { maxEdge, format, quality }: { maxEdge: number; format: ImageType; quality: number },
) {
  const resized = () =>
    open(input).autoOrient().resize({
      width: maxEdge,
      height: maxEdge,
      fit: 'inside',
      withoutEnlargement: true,
    });
  try {
    const { data, info } = await encode(resized(), format, quality).toBuffer({
      resolveWithObject: true,
    });
    return { image: data, pixels: info.width * info.height };
  } catch (error) {
    try {
      await resized().raw().toBuffer();
    } catch {
      return undefined;
    }
    throw error;
  }
}

function encode(image: Sharp, format: ImageType, quality: number) {
  switch (format) {
    case 'jpeg':
      return image.flatten({ background: 'white' }).jpeg({ quality });
    case 'webp':
      return image.webp({ quality, effort: 2 });
    case 'png':
      return image.png();
  }
}
