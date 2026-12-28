import { describe, expect, it } from 'vitest';
import { checkRequestSchema, limits } from '#/schema.ts';

const accepts = (request: unknown) => checkRequestSchema.safeParse(request).success;

describe('checkRequestSchema', () => {
  it('takes a document of 2,000,000 characters and rejects one more', () => {
    expect(limits).toEqual({ document: 2_000_000, schema: 500_000, errors: 50 });
    const document = ' '.repeat(2_000_000);
    expect([
      accepts({ kind: 'openapi', document }),
      accepts({ kind: 'openapi', document: `${document} ` }),
      accepts({ kind: 'json-schema', schema: '{}', document }),
      accepts({ kind: 'json-schema', schema: '{}', document: `${document} ` }),
    ]).toEqual([true, false, true, false]);
  });

  it('takes a schema of 500,000 characters and rejects one more', () => {
    const schema = ' '.repeat(500_000);
    expect([
      accepts({ kind: 'json-schema', document: '', schema }),
      accepts({ kind: 'json-schema', document: '', schema: `${schema} ` }),
    ]).toEqual([true, false]);
  });

  it('rejects unknown kinds, unknown fields and fields of the wrong kind or type', () => {
    expect([
      accepts({ kind: 'openapi', document: '' }),
      accepts({ kind: 'xml', document: '' }),
      accepts({ kind: 'openapi', document: '', schema: '{}' }),
      accepts({ kind: 'json-schema', document: '' }),
      accepts({ kind: 'openapi', document: {} }),
      accepts({ kind: 'openapi' }),
    ]).toEqual([true, false, false, false, false, false]);
  });
});
