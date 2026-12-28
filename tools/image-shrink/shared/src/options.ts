import { z } from 'zod';
import { imageTypes } from '#/imageType.ts';

export const maxImageBytes = 4_400_000;

export const shrinkOptionsSchema = z.strictObject({
  maxEdge: z.coerce.number().int().min(64).max(4096).default(1568),
  format: z.enum(['keep', ...imageTypes]).default('keep'),
  quality: z.coerce.number().int().min(1).max(100).default(80),
});

export type ShrinkOptions = z.infer<typeof shrinkOptionsSchema>;
