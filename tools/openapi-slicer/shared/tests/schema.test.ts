import { describe, expect, it } from 'vitest';
import { limits, utf8Length } from '#/limits.ts';
import { listRequestSchema, sliceRequestSchema } from '#/schema.ts';

const slice = (operations: unknown, more = {}) =>
  sliceRequestSchema.safeParse({ spec: 'x', operations, ...more });

describe('request schemas', () => {
  it.each(['get', 'PUT', 'Post', 'delete', 'OPTIONS', 'head', 'patch', 'Trace'])(
    'accepts the method %s in any letter case and gives lower case',
    (method) => {
      expect(slice([{ method, path: '/a' }]).data?.operations).toEqual([
        { method: method.toLowerCase(), path: '/a' },
      ]);
    },
  );

  it('accepts an operationId and an output format', () => {
    expect(slice([{ operationId: 'a' }], { output: 'yaml' }).data).toEqual({
      spec: 'x',
      operations: [{ operationId: 'a' }],
      output: 'yaml',
    });
  });

  it.each([
    ['both forms in one item', [{ operationId: 'SECRET', method: 'get', path: '/SECRET' }]],
    ['a method without a path', [{ method: 'get' }]],
    ['an unknown method', [{ method: 'SECRET', path: '/a' }]],
    ['no item', []],
    ['51 items', Array.from({ length: 51 }, () => ({ operationId: 'SECRET' }))],
  ])('rejects %s and does not quote the value', (_name, operations) => {
    const result = slice(operations);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).not.toMatch(/secret/i);
  });

  it('accepts 50 items and rejects an unknown field or output', () => {
    const fifty = Array.from({ length: 50 }, () => ({ operationId: 'a' }));

    expect(slice(fifty).success).toBe(true);
    expect(slice(fifty, { output: 'xml' }).success).toBe(false);
    expect(slice(fifty, { format: 'json' }).success).toBe(false);
  });

  it('accepts 4,000,000 characters of input and not one more', () => {
    const spec = 'x'.repeat(limits.specLength);

    expect(listRequestSchema.safeParse({ spec }).success).toBe(true);
    expect(listRequestSchema.safeParse({ spec: `${spec}x` }).success).toBe(false);
    expect(slice([{ operationId: 'a' }], { spec: `${spec}x` }).success).toBe(false);
  });
});

describe('utf8Length', () => {
  it.each(['abc', 'é', 'ế', '😀', 'a😀b', ''])('counts the bytes of %j', (text) => {
    expect(utf8Length(text)).toBe(new TextEncoder().encode(text).length);
  });
});
