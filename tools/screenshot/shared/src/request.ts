import { z } from 'zod';

export const limits = {
  urlLength: 2048,
  selectorLength: 500,
  width: { min: 320, max: 1920 },
  height: { min: 200, max: 2000 },
  scale: { min: 1, max: 3 },
  delay: { min: 0, max: 5000 },
  quality: { min: 1, max: 100 },
  offset: { min: 0, max: 1_000_000 },
} as const;

export const formats = ['png', 'jpeg', 'webp'] as const;
export const defaultDevice = 'desktop';
export const presetScreens = {
  desktop: { width: 1280, height: 800, scale: 1 },
  tablet: { width: 768, height: 1024, scale: 2 },
  mobile: { width: 390, height: 844, scale: 3 },
} as const;

const wholeNumber = ({ min, max }: { min: number; max: number }) => z.int().min(min).max(max);

const clipSchema = z.strictObject({
  x: z.int().min(0),
  y: z.int().min(0),
  width: z.int().min(1),
  height: z.int().min(1),
});

export const screenshotRequestSchema = z
  .strictObject({
    url: z.string().max(limits.urlLength).refine(isWebAddress, {
      message: 'Expected an http or https URL without a user name or password',
    }),
    device: z.string().max(100).optional(),
    width: wholeNumber(limits.width).optional(),
    height: wholeNumber(limits.height).optional(),
    scale: z.number().min(limits.scale.min).max(limits.scale.max).optional(),
    fullPage: z.boolean().default(false),
    offset: wholeNumber(limits.offset).default(0),
    selector: z.string().min(1).max(limits.selectorLength).optional(),
    clip: clipSchema.optional(),
    delay: wholeNumber(limits.delay).default(0),
    format: z.enum(formats).default('png'),
    quality: wholeNumber(limits.quality).default(80),
  })
  .superRefine((request, context) => {
    const { device, width, height, scale, fullPage, offset, selector, clip } = request;
    const reject = (field: string, message: string) =>
      context.addIssue({ code: 'custom', path: [field], message });

    const customSize = [width, height, scale].some((value) => value !== undefined);
    if (device !== undefined && customSize) {
      reject('device', 'Send either device or width, height and scale');
    } else if (customSize && width === undefined) {
      reject('width', 'Required for a custom size');
    } else if (customSize && height === undefined) {
      reject('height', 'Required for a custom size');
    }

    if (offset > 0 && !fullPage) reject('offset', 'Only allowed with fullPage: true');

    if (clip && (fullPage || selector !== undefined)) {
      reject('clip', 'Send only one of fullPage, selector and clip');
    } else if (selector !== undefined && fullPage) {
      reject('selector', 'Send only one of fullPage, selector and clip');
    }
  });

export type ScreenshotRequest = z.infer<typeof screenshotRequestSchema>;
export type ScreenshotRequestInput = z.input<typeof screenshotRequestSchema>;
export type Device = { name: string; width: number; height: number; scale: number };

function isWebAddress(value: string) {
  const url = URL.parse(value);
  return (
    url !== null && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
  );
}
