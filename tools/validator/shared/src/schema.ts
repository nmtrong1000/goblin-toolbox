import { z } from 'zod';

export const limits = { document: 2_000_000, schema: 500_000, errors: 50 } as const;

const document = z.string().max(limits.document);

export const checkRequestSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('json-schema'),
    document,
    schema: z.string().max(limits.schema),
  }),
  z.strictObject({ kind: z.literal('openapi'), document }),
]);

export type CheckRequest = z.infer<typeof checkRequestSchema>;
