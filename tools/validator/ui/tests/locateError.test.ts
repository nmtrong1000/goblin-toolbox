import { describe, expect, it } from 'vitest';
import { locateError } from '#/lib/locateError.ts';

const json = `{
  "name": "a",
  "age": "x",
  "list": [
    1,
    [2,
      3]
  ],
  "paths": {
    "/a": {
      "get": 1
    }
  },
  "til~de": 1
}`;

const yamlText = `name: a
age: x
list:
  - 1
  - - 2
    - 3
paths:
  /a:
    get: 1
til~de: 1`;

function lineOf(text: string, offset: number): number {
  return text.slice(0, offset).split('\n').length;
}

function line(text: string, kind: 'json-schema' | 'openapi', path: string, at?: number) {
  const error = { path, rule: at ? 'parse' : 'type', line: at } as const;
  return lineOf(text, locateError(text, kind, error));
}

describe.each([
  ['JSON', json, 'json-schema', [3, 7, 11, 14, 9]],
  ['YAML', yamlText, 'openapi', [2, 6, 9, 10, 7]],
] as const)('locateError in %s', (_name, text, kind, [age, item, get, tilde, paths]) => {
  it.each([
    ['/age', age],
    ['/list/1/1', item],
    ['/paths/~1a/get', get],
    ['/til~0de', tilde],
    ['', 1],
    ['/paths/missing/deeper', paths],
  ])('finds %j', (path, expected) => {
    expect(line(text, kind, path)).toBe(expected);
  });
});

describe('locateError', () => {
  it('finds a place in an OpenAPI document written as JSON', () => {
    expect(line(json, 'openapi', '/paths/~1a/get')).toBe(11);
  });

  it('uses the line of a parse error', () => {
    expect(line('a: 1\nb: [\n\nc', 'openapi', '', 3)).toBe(3);
  });

  it('counts a CRLF line break as one character, like the editor', () => {
    const offset = locateError('{\r\n"a": 1,\r\n"age": 2}', 'json-schema', {
      path: '/age',
      rule: 'type',
    });
    expect(offset).toBe('{\n"a": 1,\n'.length);
  });

  it('follows a YAML alias to the anchored part', () => {
    expect(line('a: &x\n  b: 1\nc: *x', 'openapi', '/c/b')).toBe(2);
  });

  it('stays fast in a YAML map with many keys', () => {
    const text = Array.from({ length: 30_000 }, (_, index) => `k${index}: 1`).join('\n');
    const startedAt = performance.now();
    expect(line(text, 'openapi', '/k29999')).toBe(30_000);
    expect(performance.now() - startedAt).toBeLessThan(2_000);
  });

  it('returns the start for a document that is too deep to search', () => {
    const text = `{"age": 1, "deep": ${'['.repeat(50_000)}${']'.repeat(50_000)}}`;
    expect(locateError(text, 'json-schema', { path: '/age', rule: 'type' })).toBe(0);
  });

  it('returns the start for an empty text', () => {
    expect(locateError('', 'openapi', { path: '/a', rule: 'type' })).toBe(0);
  });
});
