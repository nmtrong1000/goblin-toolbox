import { describe, expect, it } from 'vitest';
import { check } from '#/check.ts';
import { ValidatorError } from '#/errors.ts';
import { englishRules } from '#/rules.ts';

const draft07 = 'http://json-schema.org/draft-07/schema#';
const draft2020 = 'https://json-schema.org/draft/2020-12/schema';

const run = (schema: unknown, document: unknown) =>
  check({
    kind: 'json-schema',
    schema: JSON.stringify(schema),
    document: JSON.stringify(document),
  });
const runText = (schema: string, document: string) =>
  check({ kind: 'json-schema', schema, document });
const places = (schema: unknown, document: unknown) =>
  run(schema, document).errors.map(({ path, rule }) => `${path} ${rule}`);
const failure = (action: () => unknown) => {
  try {
    action();
  } catch (error) {
    return error instanceof ValidatorError ? { code: error.code, message: error.message } : error;
  }
  return undefined;
};

describe('check with a JSON Schema', () => {
  it.each([draft2020, draft07])('finds a missing and a wrong property with %s', ($schema) => {
    const schema = {
      $schema,
      type: 'object',
      properties: { name: { type: 'string' }, age: { type: 'integer' } },
      required: ['name'],
    };
    const result = run(schema, { age: 'secret-value' });
    expect(result).toMatchObject({ valid: false, errorCount: 2 });
    expect(result.errors).toHaveLength(2);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        { path: '', rule: 'required', message: 'Must have the property "name".' },
        { path: '/age', rule: 'type', message: 'Must be of type integer.' },
      ]),
    );
    expect(JSON.stringify(result)).not.toContain('secret-value');
    expect(run(schema, { name: 'An', age: 30 })).toEqual({
      valid: true,
      errorCount: 0,
      errors: [],
    });
  });

  it.each([
    [49, 49],
    [50, 50],
    [51, 50],
    [120, 50],
  ])('counts %i errors and lists %i, the same on a second run', (count, listed) => {
    const schema = { items: { type: 'string' } };
    const first = run(schema, Array(count).fill(1));
    expect(first.errorCount).toBe(count);
    expect(first.errors).toHaveLength(listed);
    expect(first.errors.at(-1)?.path).toBe(`/${listed - 1}`);
    expect(run(schema, Array(count).fill(1))).toEqual(first);
  });

  it.each([
    ['{ "name": \n', 2],
    ['{\n"a": 1,\n}', 3],
    ['', 1],
    ['{\n"a": secret-value }', 2],
    ['// note\n{}', 1],
  ])('reports %j as a parse error with its line', (document, line) => {
    const result = runText('{}', document);
    expect(result).toEqual({
      valid: false,
      errorCount: 1,
      errors: [{ path: '', rule: 'parse', message: `Cannot be read. See line ${line}.`, line }],
    });
  });

  it.each([
    ['an unknown type', { type: 'nothing' }, '/type: '],
    [
      'a wrong value deep inside',
      { properties: { a: { minLength: -1 } } },
      '/properties/a/minLength: ',
    ],
    ['an old draft', { $schema: 'http://json-schema.org/draft-04/schema#' }, '/$schema: '],
    ['a $schema that is not text', { $schema: 7 }, '/$schema: '],
    [
      'a missing target the document does not reach',
      { properties: { other: { $ref: '#/$defs/nope' } } },
      '/properties/other/$ref: ',
    ],
    ['a missing dynamic target', { not: { $dynamicRef: '#nope' } }, '/not/$dynamicRef: '],
    ['a schema at a URL', { $ref: 'https://example.com/x.json' }, '/$ref: '],
    ['a wrong pattern', { pattern: '(' }, '/pattern: '],
    ['a wrong property pattern', { patternProperties: { '(': {} } }, '/patternProperties/(: '],
    ['a wrong pattern in draft 07', { $schema: draft07, pattern: '(' }, '/pattern: '],
    ['the same $id twice', { $defs: { a: { $id: 'x' }, b: { $id: 'x' } } }, ''],
    ['a list', [], ''],
  ])('rejects a schema with %s', (_name, schema, place) => {
    const result = failure(() => run(schema, {}));
    expect(result).toMatchObject({ code: 'INVALID_SCHEMA' });
    expect(result).toHaveProperty(
      'message',
      expect.stringMatching(/^The schema is not valid\. .+\.$/),
    );
    expect(result).toHaveProperty('message', expect.stringContaining(`not valid. ${place}`));
  });

  it('rejects a schema that is not JSON and names the line', () => {
    expect(failure(() => runText('{\n"type": }', '{}'))).toEqual({
      code: 'INVALID_SCHEMA',
      message: 'The schema is not valid. Cannot be read. See line 2.',
    });
  });

  it('writes a key with special characters as a JSON Pointer', () => {
    const key = 'a/b~c é%';
    expect(places({ properties: { [key]: { type: 'string' } } }, { [key]: 1 })).toEqual([
      '/a~1b~0c é% type',
    ]);
  });

  it('ignores one byte order mark at the start', () => {
    expect(runText('\uFEFF{"type":"string"}', '\uFEFF\n1').errors).toEqual([
      { path: '', rule: 'type', message: 'Must be of type string.' },
    ]);
    expect(runText('{}', '\uFEFF\uFEFF1').errors[0]?.rule).toBe('parse');
  });

  it('takes a boolean as a schema', () => {
    expect(run(true, 1).valid).toBe(true);
    expect(places(false, 1)).toEqual([' false']);
  });
});

const secret = 'secret-value';
const cases: [rule: string, schema: object | boolean, document: unknown, expected: string][] = [
  ['type', { type: ['integer', 'null'] }, secret, 'integer, null'],
  ['enum', { enum: ['a', 1] }, secret, '"a", 1'],
  ['const', { const: { a: 1 } }, secret, '{"a":1}'],
  ['not', { not: { type: 'string' } }, secret, '{"type":"string"}'],
  ['anyOf', { anyOf: [{ type: 'null' }, { minLength: 50 }] }, secret, 'null'],
  ['oneOf', { oneOf: [{ type: 'null' }, { maxLength: 1 }] }, secret, 'null'],
  ['oneOf', { oneOf: [{ type: 'string' }, { minLength: 1 }] }, secret, 'exactly one option.'],
  ['required', { required: ['a "b"'] }, { b: secret }, 'a "b"'],
  ['minProperties', { minProperties: 2 }, { b: secret }, '2'],
  ['maxProperties', { maxProperties: 0 }, { b: secret }, '0'],
  ['propertyNames', { propertyNames: { maxLength: 3 } }, { long: secret }, '3'],
  ['dependentRequired', { dependentRequired: { b: ['c'] } }, { b: secret }, 'property "c"'],
  ['dependencies', { $schema: draft07, dependencies: { b: ['c'] } }, { b: secret }, 'property "c"'],
  ['properties', { properties: { b: false } }, { b: secret }, 'not allowed'],
  ['patternProperties', { patternProperties: { b: false } }, { b: secret }, 'not allowed'],
  ['additionalProperties', { additionalProperties: false }, { b: secret }, 'not allowed'],
  ['unevaluatedProperties', { unevaluatedProperties: false }, { b: secret }, 'not allowed'],
  ['minItems', { minItems: 2 }, [secret], '2'],
  ['maxItems', { maxItems: 0 }, [secret], '0'],
  ['prefixItems', { prefixItems: [false] }, [secret], 'not allowed'],
  ['items', { items: false }, [secret], 'not allowed'],
  [
    'additionalItems',
    { $schema: draft07, items: [true], additionalItems: false },
    [1, secret],
    'not allowed',
  ],
  ['unevaluatedItems', { unevaluatedItems: false }, [secret], 'not allowed'],
  ['contains', { contains: { type: 'null' } }, [secret], '{"type":"null"}'],
  ['minContains', { contains: { type: 'null' }, minContains: 2 }, [secret, secret, null], '2'],
  ['maxContains', { contains: { type: 'string' }, maxContains: 1 }, [secret, secret], '1'],
  ['uniqueItems', { uniqueItems: true }, [secret, secret], 'different'],
  ['minimum', { minimum: 1_000_000 }, 987654, '1000000'],
  ['maximum', { maximum: 5 }, 987654, '5'],
  ['exclusiveMinimum', { exclusiveMinimum: 1_000_000 }, 987654, '1000000'],
  ['exclusiveMaximum', { exclusiveMaximum: 5 }, 987654, '5'],
  ['multipleOf', { multipleOf: 10 }, 987654, '10'],
  ['minLength', { minLength: 50 }, secret, '50'],
  ['maxLength', { maxLength: 3 }, secret, '3'],
  ['pattern', { pattern: '^\\d+$' }, secret, '^\\d+$'],
  ['format', { format: 'email' }, secret, 'email'],
  ['false', { allOf: [false] }, secret, 'not allowed'],
];

describe('messages', () => {
  it.each(cases)(
    '%s says what was expected and not what was found',
    (rule, schema, document, expected) => {
      const result = run(schema, document);
      expect(result).toMatchObject({ valid: false, errorCount: 1, errors: [{ rule }] });
      expect(result.errors[0].message).toContain(expected);
      expect(result.errors[0].message).not.toMatch(/secret-value|987654|\{\{/);
    },
  );

  it('have a case for every rule', () => {
    const covered = new Set([...cases.map(([rule]) => rule), 'parse', '$ref']);
    expect(Object.keys(englishRules).sort()).toEqual([...covered].sort());
  });

  it('use the given templates', () => {
    const templates = { ...englishRules, const: 'Phải là {{expected}}.' };
    const request = { kind: 'json-schema', schema: '{"const":"$&"}', document: '1' } as const;
    expect(check(request, templates).errors[0]?.message).toBe('Phải là "$&".');
  });

  it('shorten a long expected value', () => {
    const { length } = String(run({ const: 'x'.repeat(5000) }, 1).errors[0]?.message);
    expect(length).toBeGreaterThan(150);
    expect(length).toBeLessThan(300);
  });

  it('list what each option expects, with the place inside the value', () => {
    const schema = {
      anyOf: [{ type: 'null' }, { properties: { a: { type: 'integer' } }, required: ['b'] }],
    };
    const result = run(schema, { a: secret, b: 1 });
    expect(result.errors).toEqual([
      {
        path: '',
        rule: 'anyOf',
        message:
          'Must match at least one option. (1) Must be of type null. (2) /a: Must be of type integer.',
      },
    ]);
  });

  it('follow $ref and $dynamicRef to the expected value', () => {
    const schema = {
      $id: 'https://example.com/strict',
      $dynamicAnchor: 'node',
      $ref: 'tree',
      $defs: {
        tree: {
          $id: 'tree',
          $dynamicAnchor: 'node',
          maxProperties: 5,
          properties: { child: { $dynamicRef: '#node' } },
        },
      },
      minProperties: 1,
    };
    expect(run(schema, { child: {} }).errors).toEqual([
      {
        path: '/child',
        rule: 'minProperties',
        message: 'The number of properties must be at least 1.',
      },
    ]);
  });
});

describe('the error list', () => {
  it('has one error for a choice, a property name and a contains count', () => {
    const option = { anyOf: [{ type: 'null' }, { type: 'boolean' }] };
    expect(places({ properties: { a: option, b: option } }, { a: 1, b: 1 })).toEqual([
      '/a anyOf',
      '/b anyOf',
    ]);
    expect(places({ propertyNames: { maxLength: 1, pattern: '^x' } }, { abc: 1, x: 1 })).toEqual([
      '/abc propertyNames',
    ]);
    expect(
      places(
        { type: 'object', properties: { a: { contains: { type: 'null' }, minContains: 1 } } },
        { a: [1, 2] },
      ),
    ).toEqual(['/a minContains']);
  });

  it('has one error for one mistake that several keywords find', () => {
    expect(places({ allOf: [{ required: ['a'] }, { required: ['a'] }] }, {})).toEqual([
      ' required',
    ]);
  });

  it('keeps errors that differ only in what was expected', () => {
    const patterns = ['^a', '^b', '^c', '^b'].map((pattern) => ({ pattern }));
    expect(run({ allOf: patterns }, 'x').errors.map(({ message }) => message)).toEqual([
      'Must match the pattern ^a.',
      'Must match the pattern ^b.',
      'Must match the pattern ^c.',
    ]);
  });

  it('keeps the errors of items next to a failed minContains', () => {
    const never = { $defs: { never: false }, minContains: 1 };
    const items = { ...never, items: { $ref: '#/$defs/never' }, contains: { type: 'string' } };
    expect(places(items, [1, 2])).toEqual(['/0 false', '/1 false', ' minContains']);
    for (const contains of [false, { $ref: '#/$defs/never' }, { allOf: [{}, false] }]) {
      expect(places({ ...never, contains }, [1, 2])).toEqual([' minContains']);
      expect(places({ properties: { a: { ...never, contains: false } } }, { a: [1] })).toEqual([
        '/a minContains',
      ]);
    }
    expect(
      places({ $ref: '#/$defs/a', $defs: { a: { contains: false, minContains: 1 } } }, [1]),
    ).toEqual([' minContains']);
  });

  it('cuts a very long path', () => {
    const name = 'n'.repeat(3_000);
    const [error] = run({ additionalProperties: { type: 'string' } }, { [name]: 1 }).errors;
    expect(error.path).toBe(`/${'n'.repeat(1_999)}…`);
    const schema = { anyOf: [{ properties: { b: { type: 'string' } } }] };
    const [choice] = run({ additionalProperties: schema }, { [name]: { b: 1 } }).errors;
    expect(choice.message).toBe('Must match at least one option. (1) /b: Must be of type string.');
  });

  it('names the wrong part behind draft 07 dependencies', () => {
    const schema = {
      $schema: draft07,
      dependencies: { a: { properties: { b: { type: 'string' } } } },
    };
    expect(places(schema, { a: 1, b: 1 })).toEqual(['/b type']);
    const names = { default: { $ref: '#/definitions/x' }, id: ['a'] };
    const keywords = {
      $schema: draft07,
      dependencies: names,
      items: { dependencies: { id: ['a'] } },
      definitions: { x: { minProperties: 2 } },
    };
    expect(places(keywords, { default: 1 })).toEqual([' minProperties']);
  });

  it('leaves out unevaluated errors that only follow from another error', () => {
    const schema = {
      allOf: [{ properties: { a: { type: 'string' }, b: { type: 'string' } } }],
      unevaluatedProperties: false,
    };
    expect(places(schema, { a: 1, b: 'x' })).toEqual(['/a type']);
    expect(places(schema, { a: 'x', c: 1 })).toEqual(['/c unevaluatedProperties']);
    expect(places({ ...schema, required: ['z'] }, { c: 1 })).toEqual([
      ' required',
      '/c unevaluatedProperties',
    ]);
    const twice = { $ref: '#/$defs/s', $defs: { s: schema }, unevaluatedProperties: false };
    expect(places(twice, { c: 1 })).toEqual(['/c unevaluatedProperties']);
    const nested = { properties: { p: schema }, unevaluatedProperties: false };
    expect(places(nested, { p: { c: 1 } })).toEqual(['/p/c unevaluatedProperties']);
  });
});

describe('a check that cannot finish', () => {
  it('fails for a document nested too deeply', () => {
    const document = `${'['.repeat(100_000)}${']'.repeat(100_000)}`;
    expect(failure(() => runText('{"items":{"$ref":"#"}}', document))).toMatchObject({
      code: 'CHECK_FAILED',
    });
  });

  it('fails for a schema that refers to itself without end', () => {
    expect(failure(() => run({ $ref: '#' }, 1))).toMatchObject({ code: 'CHECK_FAILED' });
  });

  it('counts a million errors or fails', () => {
    const document = `[${'1,'.repeat(999_999)}1]`;
    expect(runText('{"items":{"type":"string"}}', document).errorCount).toBe(1_000_000);
    expect(
      failure(() =>
        runText('{"properties":{"a":{"items":{"type":"string"}}}}', `{"a":${document}}`),
      ),
    ).toMatchObject({ code: 'CHECK_FAILED' });
  });

  it('gives a fixed text without content', () => {
    const schema = '{"additionalProperties":{"type":"string"}}';
    expect(failure(() => runText(schema, '{"secret-\\ud800":1}'))).toEqual({
      code: 'CHECK_FAILED',
      message:
        'The check could not finish. The content may be nested too deeply, have too many errors, or have a part that this tool cannot read.',
    });
  });
});

describe('isolation', () => {
  it('keeps a schema with an official $id away from the next check', () => {
    run({ $id: draft2020, $vocabulary: {} }, 1);
    run({ $schema: draft07, $id: draft07 }, 1);
    expect(failure(() => run({ type: 'nothing' }, 1))).toMatchObject({ code: 'INVALID_SCHEMA' });
    expect(failure(() => run({ $schema: draft07, type: 'nothing' }, 1))).toMatchObject({
      code: 'INVALID_SCHEMA',
    });
    expect(places({ type: 'string' }, 1)).toEqual([' type']);
  });
});

describe('names in a $ref', () => {
  const draft07 = 'http://json-schema.org/draft-07/schema#';
  it.each(['Foo[Bar]', 'List<String>', 'a b', 'địa chỉ', 'a^b|c', 'a"b'])(
    'can have any character: %s',
    (name) => {
      for (const [keyword, $schema] of [
        ['$defs', undefined],
        ['definitions', draft07],
      ] as const) {
        const schema = JSON.stringify({
          $schema,
          properties: { p: { $ref: `#/${keyword}/${name}` } },
          [keyword]: { [name]: { type: 'string' } },
        });
        const result = check({ kind: 'json-schema', schema, document: '{"p": 1}' });
        expect(result.errors).toMatchObject([{ path: '/p', rule: 'type' }]);
      }
    },
  );
});
