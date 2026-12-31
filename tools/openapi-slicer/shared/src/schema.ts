import { z } from 'zod';
import { limits } from '#/limits.ts';
import { errorMessage } from '#/errorMessages.ts';

export const methods = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;

const spec = z
  .string()
  .max(limits.specLength, errorMessage({ kind: 'TOO_LONG', limit: limits.specLength }));

export const specFormatSchema = z.enum(['json', 'yaml']);

export const operationSelectorSchema = z.union(
  [
    z.strictObject({
      method: z.string().toLowerCase().pipe(z.enum(methods)),
      path: z.string(),
    }),
    z.strictObject({ operationId: z.string() }),
  ],
  { error: 'Expected an HTTP method and a path, or only an operationId' },
);

export const listRequestSchema = z.strictObject({ spec });

export const sliceRequestSchema = z.strictObject({
  spec,
  operations: z.array(operationSelectorSchema).min(1).max(limits.operations),
  output: specFormatSchema.optional(),
});

export type HttpMethod = (typeof methods)[number];
export type SpecFormat = z.infer<typeof specFormatSchema>;
export type OperationSelector = z.infer<typeof operationSelectorSchema>;
export type ListRequest = z.infer<typeof listRequestSchema>;
export type SliceRequest = z.infer<typeof sliceRequestSchema>;
