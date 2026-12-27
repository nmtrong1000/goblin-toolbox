import { imageTypeOf, type ImageType } from '@goblin/tool-image-shrink-shared/imageType';
import { maxImageBytes, type ShrinkOptions } from '@goblin/tool-image-shrink-shared/options';
import { readHeader, resizeImage } from '#/integrations/imageProcessor.ts';
import { hasTooManyScans, isAnimatedPng } from '#/services/imageBytes.ts';
import { runInQueue } from '#/services/jobQueue.ts';

const maxPixels = 50_000_000;
const maxSide = 65_535;
const maxChannels = 4;

const messages = {
  INVALID_IMAGE:
    'The body is not a PNG, JPEG or WebP image, or the image is damaged or has an unusual structure.',
  UNSUPPORTED_IMAGE: 'Animated images are not supported.',
  IMAGE_TOO_LARGE: 'The image has more than 50,000,000 pixels or a side longer than 65,535 pixels.',
  OUTPUT_TOO_LARGE:
    'The result is larger than 4,400,000 bytes. Use a smaller maxEdge, or format webp or jpeg.',
};

export type ShrinkErrorCode = keyof typeof messages;

export type ImageFacts = {
  formatIn?: ImageType;
  formatOut?: ImageType;
  pixelsIn?: number;
  pixelsOut?: number;
  bytesOut?: number;
};

export class ShrinkError extends Error {
  constructor(
    readonly code: ShrinkErrorCode,
    readonly facts: ImageFacts = {},
  ) {
    super(messages[code]);
  }
}

export async function shrinkImage(input: Buffer, { maxEdge, format, quality }: ShrinkOptions) {
  const formatIn = imageTypeOf(input);
  if (!formatIn) throw new ShrinkError('INVALID_IMAGE');
  const formatOut = format === 'keep' ? formatIn : format;
  const header = await readHeader(input);
  if (header?.format !== formatIn || header.channels > maxChannels) {
    throw new ShrinkError('INVALID_IMAGE', { formatIn, formatOut });
  }
  const pixelsIn = header.width * header.height;
  const facts = { formatIn, formatOut, pixelsIn };
  if (header.animated || (formatIn === 'png' && isAnimatedPng(input))) {
    throw new ShrinkError('UNSUPPORTED_IMAGE', facts);
  }
  if (pixelsIn > maxPixels || Math.max(header.width, header.height) > maxSide) {
    throw new ShrinkError('IMAGE_TOO_LARGE', facts);
  }
  if (formatIn === 'jpeg' && hasTooManyScans(input)) throw new ShrinkError('INVALID_IMAGE', facts);
  const result = await runInQueue(() =>
    resizeImage(input, { maxEdge, format: formatOut, quality }),
  );
  if (!result) throw new ShrinkError('INVALID_IMAGE', facts);
  const { image, pixels } = result;
  const allFacts = { ...facts, pixelsOut: pixels, bytesOut: image.length };
  if (image.length > maxImageBytes) throw new ShrinkError('OUTPUT_TOO_LARGE', allFacts);
  return { image, facts: allFacts };
}
