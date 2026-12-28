import { describe, expect, it } from 'vitest';
import { check } from '#/check.ts';

const draft07 = 'http://json-schema.org/draft-07/schema#';
const outcome = (schema: object, document: unknown) => {
  try {
    const { errors } = check({
      kind: 'json-schema',
      schema: JSON.stringify(schema),
      document: JSON.stringify(document),
    });
    return errors.map(({ path, rule }) => `${path} ${rule}`);
  } catch (error) {
    return error instanceof Error ? error.message : error;
  }
};

describe('unknown keywords and plain data in a schema', () => {
  it.each([
    ['example', { properties: { a: { example: { id: 1 } }, b: { example: { id: 1 } } } }],
    ['a $ref in an unknown keyword', { 'x-source': { $ref: 'https://example.com/other' } }],
    ['an $id in an unknown keyword', { 'x-a': { $id: 'same' }, 'x-b': { $id: 'same' } }],
    ['the old keyword id', { properties: { a: { id: 'same' }, b: { id: 'same' } } }],
    ['plain data', { default: { $ref: '#/no' }, examples: [{ $ref: '#/no' }], $id: 'x' }],
    ['an internal name of the library', { __absolute_uri__: 5, __absolute_ref__: 5 }],
    ['a keyword of a later draft', { $schema: draft07, unevaluatedProperties: false }],
  ])('are ignored: %s', (_name, schema) => {
    expect(outcome(schema, { c: 1 })).toEqual([]);
  });

  it('can be the target of a $ref', () => {
    const components = {
      list: { items: { $ref: '#/components/text' } },
      text: { type: 'string' },
      'a b': { $id: 'https://example.com/b', $ref: '#/x-c', 'x-c': { type: 'null' } },
    };
    const first = { $ref: '#/components/list/items' };
    const schema = {
      components,
      properties: { first, list: { $ref: '#/components/list' }, b: { $ref: '#/components/a%20b' } },
    };
    expect(outcome(schema, { first: 1, list: ['x', 1], b: 1 })).toEqual([
      '/first type',
      '/list/1 type',
      '/b type',
    ]);
    const old = { $schema: draft07, $ref: '#/$defs/a', $defs: { a: { type: 'string' } } };
    expect(outcome(old, 1)).toEqual([' type']);
  });

  it('must be a valid schema when a $ref points to it', () => {
    expect(outcome({ $ref: '#/x/a', x: { a: { items: { type: 'strng' } } } }, 1)).toContain(
      'The schema is not valid. /x/a/items/type: Must match',
    );
    expect(outcome({ $ref: '#/x/a', x: { a: { $ref: '#/x/b' } } }, 1)).toBe(
      'The schema is not valid. /x/a/$ref: Must point to a part that exists.',
    );
    expect(outcome({ $ref: '#/x/a', x: { a: [] } }, 1)).toBe(
      'The schema is not valid. /$ref: Must point to a part that exists.',
    );
  });
});

describe('an unknown format', () => {
  it.each(['hasOwnProperty', '__proto__', 'constructor', 'my-format'])(
    '%s is ignored',
    (format) => {
      expect(outcome({ format }, 'x')).toEqual([]);
    },
  );
});

describe('$id', () => {
  it('is ignored next to $ref in draft 07', () => {
    const schema = {
      $schema: draft07,
      $id: 'https://example.com/base/',
      definitions: {
        foo: { $id: 'foo.json', type: 'string' },
        base: { $id: 'https://example.com/foo.json', type: 'number' },
      },
      items: { $id: 'https://example.com/other/', $ref: 'foo.json' },
    };
    expect(outcome(schema, ['a', 1])).toEqual(['/1 type']);
  });

  it('does not change the place in the message', () => {
    const a = { $id: 'a.json', properties: { x: { $ref: '#/nope' } } };
    expect(outcome({ $defs: { a } }, 1)).toBe(
      'The schema is not valid. /$defs/a/properties/x/$ref: Must point to a part that exists.',
    );
  });
});
