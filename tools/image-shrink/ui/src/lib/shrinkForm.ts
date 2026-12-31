/*
 * Quality means nothing for a PNG result, so the typed value is dropped there: a disabled field must
 * never block an upload.
 */
import type { ImageType } from '@goblin/tool-image-shrink-shared/imageType';
import { type ShrinkOptions, shrinkOptionsSchema } from '@goblin/tool-image-shrink-shared/options';

export type ShrinkForm = { maxEdge: string; format: ShrinkOptions['format']; quality: string };

export const formatNames = { jpeg: 'JPEG', webp: 'WebP', png: 'PNG' };

export const defaultForm: ShrinkForm = { maxEdge: '1568', format: 'keep', quality: '80' };

export function parseForm(form: ShrinkForm, sourceType?: ImageType) {
  const pngResult = form.format === 'png' || (form.format === 'keep' && sourceType === 'png');
  const parsed = shrinkOptionsSchema.safeParse({
    ...form,
    quality: pngResult ? undefined : form.quality,
  });
  const invalid = new Set(parsed.error?.issues.map((issue) => issue.path[0]));
  return { options: parsed.data, invalid, pngResult };
}
