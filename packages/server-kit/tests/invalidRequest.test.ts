import { describe, expect, it } from 'vitest';
import { invalidRequestMessage } from '#/index.ts';

const missing = {
  code: 'invalid_type',
  path: ['schema', 'tables', 0, 'columns', 12, 'nullable'],
  message: 'Invalid input: expected boolean, received undefined',
};
const unknown = (path: PropertyKey[]) => ({
  code: 'unrecognized_keys',
  path,
  message: 'Unrecognized key: "secretName"',
});

describe('invalidRequestMessage', () => {
  it('names a nested field with array indexes and the rule it breaks', () => {
    expect(invalidRequestMessage([missing])).toBe(
      'The request is invalid. schema.tables[0].columns[12].nullable: Invalid input: expected boolean, received undefined.',
    );
  });

  it('calls an empty path body', () => {
    const issue = {
      code: 'invalid_type',
      path: [],
      message: 'Invalid input: expected object, received array',
    };

    expect(invalidRequestMessage([issue])).toBe(
      'The request is invalid. body: Invalid input: expected object, received array.',
    );
  });

  it('calls an empty path by the given root', () => {
    expect(invalidRequestMessage([unknown([])], 'query')).toBe(
      'The request is invalid. query: Unknown field.',
    );
  });

  it.each([
    [[], 'body'],
    [['schema', 'tables', 0], 'schema.tables[0]'],
  ])('names only the parent of an unknown field at %j', (path, parent) => {
    expect(invalidRequestMessage([unknown(path)])).toBe(
      `The request is invalid. ${parent}: Unknown field.`,
    );
  });

  it('reports only the first issue', () => {
    const message = invalidRequestMessage([missing, unknown(['options'])]);

    expect(message).toContain('nullable');
    expect(message).not.toContain('options');
  });
});
