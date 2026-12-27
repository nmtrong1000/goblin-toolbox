/*
 * The body holds only what the user's choices need. An empty number field becomes NaN, not 0, so
 * the schema refuses it. The schema allows an empty device name, so Other is checked here.
 */
import {
  screenshotRequestSchema,
  type ScreenshotRequestInput,
} from '@goblin/tool-screenshot-shared/request';
import type { FieldName, FormValues } from '#/lib/form.ts';

const clipFields: Record<string, FieldName> = {
  x: 'x',
  y: 'y',
  width: 'clipWidth',
  height: 'clipHeight',
};

const toNumber = (text: string) => (text.trim() === '' ? Number.NaN : Number(text));

function toUrl(text: string) {
  const url = text.trim();
  return url === '' || /^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `https://${url}`;
}

export function buildRequest(values: FormValues): ScreenshotRequestInput {
  const { device, target, format, delay } = values;
  return {
    url: toUrl(values.url),
    ...(device === 'custom'
      ? {
          width: toNumber(values.width),
          height: toNumber(values.height),
          scale: toNumber(values.scale),
        }
      : { device: device === 'other' ? values.otherDevice : device }),
    ...(target === 'fullPage' && { fullPage: true }),
    ...(target === 'section' && { selector: values.selector.trim() }),
    ...(target === 'area' && {
      clip: {
        x: toNumber(values.x),
        y: toNumber(values.y),
        width: toNumber(values.clipWidth),
        height: toNumber(values.clipHeight),
      },
    }),
    format,
    ...(format !== 'png' && { quality: toNumber(values.quality) }),
    ...(delay.trim() !== '' && Number(delay) !== 0 && { delay: Number(delay) }),
  };
}

export function invalidFields(values: FormValues): FieldName[] {
  const parsed = screenshotRequestSchema.safeParse(buildRequest(values));
  const fields = (parsed.error?.issues ?? []).map(({ path }) => {
    if (path[0] === 'clip') return clipFields[String(path[1])];
    return path[0] === 'device' ? 'otherDevice' : (String(path[0]) as FieldName);
  });
  if (values.device === 'other' && values.otherDevice === '') fields.push('otherDevice');
  return [...new Set(fields.filter((field) => field !== undefined))];
}
