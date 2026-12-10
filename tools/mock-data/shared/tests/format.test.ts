import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { Dataset } from '#/dataset.ts';
import { csvFiles, formatText } from '#/format/index.ts';
import { generate } from '#/generate.ts';
import { assertSize, minifiedText, toOutputFile, utf8Length } from '#/output.ts';
import { newColumn, sampleRequest } from '#/sample.ts';
import type { MockDataRequest, Output } from '#/schema.ts';

const fixture = (): MockDataRequest => {
  const request = sampleRequest('vi');
  request.options.seed = 2026;
  request.schema.tables[0].rows = { mode: 'fixed', count: 3 };
  request.schema.tables[1].rows = { mode: 'fixed', count: 2 };
  request.schema.tables[2].columns.push(
    newColumn('note', { kind: 'enum', values: ['say "hi", ok', "it's\nnew", 'a\\b & <c>'] }),
  );
  request.schema.tables.push({
    name: 'employees',
    rows: { mode: 'fixed', count: 3 },
    columns: [
      newColumn('id', { kind: 'primaryKey', strategy: 'uuid' }),
      newColumn('manager_id', { kind: 'foreignKey', table: 'employees' }, { nullable: true }),
    ],
  });
  return request;
};

const outputs: [string, Output][] = [
  ['json', { format: 'json' }],
  ['elements.xml', { format: 'xml', columns: 'elements' }],
  ['attributes.xml', { format: 'xml', columns: 'attributes' }],
  ['mysql.sql', { format: 'sql', dialect: 'mysql' }],
  ['postgresql.sql', { format: 'sql', dialect: 'postgresql' }],
  ['mssql.sql', { format: 'sql', dialect: 'mssql' }],
];

describe('formats', () => {
  const dataset = generate(fixture());

  for (const [name, output] of outputs) {
    it(`matches the golden ${name} file, pretty and minified`, async () => {
      await expect(formatText(dataset, output, { pretty: true })).toMatchFileSnapshot(
        `golden/pretty.${name}`,
      );
      await expect(formatText(dataset, output, { pretty: false })).toMatchFileSnapshot(
        `golden/minified.${name}`,
      );
    });
  }

  it('matches the golden CSV files', async () => {
    for (const file of csvFiles(dataset)) {
      await expect(file.text).toMatchFileSnapshot(`golden/${file.name}`);
    }
  });

  it('writes JSON that parses back to the dataset', () => {
    const parsed = JSON.parse(formatText(dataset, { format: 'json' }, { pretty: false }));
    expect(Object.keys(parsed)).toEqual(['users', 'products', 'orders', 'employees']);
    expect(parsed.users).toHaveLength(3);
    expect(parsed.employees[0].manager_id).toBeNull();
  });

  it('writes CSV that parses back to the same cells', () => {
    const orders = dataset.tables[2];
    const text = csvFiles(dataset)[2].text;
    const parsed = parseCsv(text);
    expect(parsed[0]).toEqual(orders.columns.map((column) => column.name));
    expect(parsed.length - 1).toBe(orders.rows.length);
    parsed.slice(1).forEach((row, index) => {
      expect(row[6]).toBe(orders.rows[index][6]);
    });
  });

  it('cuts each table to the preview row limit', () => {
    const preview = JSON.parse(
      formatText(dataset, { format: 'json' }, { pretty: true, rowLimit: 1 }),
    );
    expect(preview.users).toHaveLength(1);
    expect(preview.orders).toHaveLength(1);
  });

  it('splits SQL inserts at 1000 rows', () => {
    const request: MockDataRequest = {
      schema: {
        tables: [
          {
            name: 'a',
            rows: { mode: 'fixed', count: 2001 },
            columns: [newColumn('id', { kind: 'primaryKey', strategy: 'increment', start: 1 })],
          },
        ],
      },
      options: { seed: 1, locale: 'en' },
      output: { format: 'sql', dialect: 'mssql' },
    };
    const sql = formatText(generate(request), request.output, { pretty: false });
    expect(sql.match(/INSERT INTO/g)).toHaveLength(3);
    expect(sql.split('\n')[0]).toBe(
      "IF OBJECTPROPERTY(OBJECT_ID(N'[a]'), 'TableHasIdentity') = 1 SET IDENTITY_INSERT [a] ON;",
    );
  });

  it('writes dates in a form each database reads the same under any date setting', () => {
    const request: MockDataRequest = {
      schema: {
        tables: [
          {
            name: 'a',
            rows: { mode: 'fixed', count: 1 },
            columns: [
              newColumn('id', { kind: 'primaryKey', strategy: 'uuid' }),
              newColumn('day', { kind: 'date', from: '2000-01-08', to: '2000-01-08' }),
            ],
          },
        ],
      },
      options: { seed: 1, locale: 'en' },
      output: { format: 'json' },
    };
    const dataset = generate(request);
    const text = (dialect: 'mysql' | 'postgresql' | 'mssql') =>
      formatText(dataset, { format: 'sql', dialect }, { pretty: false });
    expect(text('mysql')).toContain(",'2000-01-08');");
    expect(text('postgresql')).toContain(",'2000-01-08');");
    expect(text('mssql')).toContain(",'20000108');");
  });
});

describe('output files', () => {
  const dataset = generate(fixture());

  it('counts UTF-8 bytes', () => {
    for (const text of ['abc', 'Đặng', '😀 ok', '']) {
      expect(utf8Length(text)).toBe(new TextEncoder().encode(text).length);
    }
  });

  it('names files and content types per format', () => {
    const files = outputs.map(([, output]) => toOutputFile(dataset, output));
    expect(files.map((file) => [file.fileName, file.contentType])).toEqual([
      ['mock-data.json', 'application/json'],
      ['mock-data.xml', 'application/xml'],
      ['mock-data.xml', 'application/xml'],
      ['mock-data.mysql.sql', 'application/sql'],
      ['mock-data.postgresql.sql', 'application/sql'],
      ['mock-data.mssql.sql', 'application/sql'],
    ]);
  });

  it('zips one CSV file per table', () => {
    const file = toOutputFile(dataset, { format: 'csv' });
    expect(file.fileName).toBe('mock-data.csv.zip');
    const entries = unzipSync(file.body as Uint8Array);
    expect(Object.keys(entries)).toEqual([
      'users.csv',
      'products.csv',
      'orders.csv',
      'employees.csv',
    ]);
    expect(strFromU8(entries['users.csv'])).toBe(csvFiles(dataset)[0].text);
  });

  it('rejects output over the byte limit', () => {
    expect(() => assertSize(4_400_000)).not.toThrow();
    expect(() => assertSize(4_400_001)).toThrow('limit');
    const large: Dataset = {
      seed: 1,
      insertOrder: [0],
      tables: [
        {
          name: 'a',
          columns: [{ name: 'text', kind: 'string', decimals: 0, identity: false }],
          rows: Array.from({ length: 20_000 }, () => ['x'.repeat(250)]),
        },
      ],
    };
    expect(() => minifiedText(large, { format: 'json' })).toThrow('limit');
    expect(() => toOutputFile(large, { format: 'csv' })).toThrow('limit');
  });
});

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\r' && text[index + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      index += 1;
    } else cell += char;
  }
  return rows;
}
