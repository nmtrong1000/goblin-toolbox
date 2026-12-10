import { describe, expect, it } from 'vitest';
import type { Dataset } from '#/dataset.ts';
import { MockDataError } from '#/errors.ts';
import { generate } from '#/generate.ts';
import { newColumn, sampleRequest } from '#/sample.ts';
import type { MockDataRequest, Table } from '#/schema.ts';

const id = () => newColumn('id', { kind: 'primaryKey', strategy: 'increment', start: 1 });
const withTables = (tables: Table[], seed = 7): MockDataRequest => ({
  schema: { tables },
  options: { seed, locale: 'en' },
  output: { format: 'json' },
});
const column = (dataset: Dataset, tableName: string, columnName: string) => {
  const table = dataset.tables.find((candidate) => candidate.name === tableName);
  if (!table) throw new Error(`no table ${tableName}`);
  const index = table.columns.findIndex((candidate) => candidate.name === columnName);
  return table.rows.map((row) => row[index]);
};
const errorCode = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error instanceof MockDataError ? error.code : String(error);
  }
  return undefined;
};

describe('generate', () => {
  it('gives the same data for the same seed and different data for another seed', () => {
    const request = { ...sampleRequest('vi'), options: { seed: 123, locale: 'vi' as const } };
    expect(generate(request)).toEqual(generate(request));
    const other = generate({ ...request, options: { seed: 124, locale: 'vi' } });
    expect(other.tables[0].rows).not.toEqual(generate(request).tables[0].rows);
  });

  it('returns a random seed that reproduces the data', () => {
    const first = generate(sampleRequest('en'));
    const again = generate({ ...sampleRequest('en'), options: { seed: first.seed, locale: 'en' } });
    expect(again).toEqual(first);
  });

  it('keeps every foreign key inside its parent table and per-parent counts in range', () => {
    const dataset = generate({ ...sampleRequest('en'), options: { seed: 9, locale: 'en' } });
    const userIds = new Set(column(dataset, 'users', 'id'));
    const productIds = new Set(column(dataset, 'products', 'id'));
    const orderUsers = column(dataset, 'orders', 'user_id');
    expect(orderUsers.every((value) => userIds.has(value))).toBe(true);
    expect(column(dataset, 'orders', 'product_id').every((value) => productIds.has(value))).toBe(
      true,
    );
    const perUser = new Map<unknown, number>();
    for (const user of orderUsers) perUser.set(user, (perUser.get(user) ?? 0) + 1);
    expect(Math.max(...perUser.values())).toBeLessThanOrEqual(5);
    expect(dataset.insertOrder).toEqual([0, 1, 2]);
  });

  it('inserts parents before children, keeping the user order otherwise', () => {
    const dataset = generate(
      withTables([
        {
          name: 'child',
          rows: { mode: 'fixed', count: 2 },
          columns: [id(), newColumn('p', { kind: 'foreignKey', table: 'parent' })],
        },
        { name: 'other', rows: { mode: 'fixed', count: 1 }, columns: [id()] },
        { name: 'parent', rows: { mode: 'fixed', count: 2 }, columns: [id()] },
      ]),
    );
    expect(dataset.insertOrder).toEqual([1, 2, 0]);
    expect(dataset.tables.map((table) => table.name)).toEqual(['child', 'other', 'parent']);
  });

  it('points self references at earlier rows only', () => {
    const dataset = generate(
      withTables([
        {
          name: 'employees',
          rows: { mode: 'fixed', count: 30 },
          columns: [
            id(),
            newColumn('manager_id', { kind: 'foreignKey', table: 'employees' }, { nullable: true }),
          ],
        },
      ]),
    );
    const managers = column(dataset, 'employees', 'manager_id');
    expect(managers[0]).toBeNull();
    managers.forEach((manager, row) => {
      if (row > 0) expect(manager as number).toBeLessThanOrEqual(row);
    });
  });

  it('fills unique columns up to the full range', () => {
    const dataset = generate(
      withTables([
        {
          name: 'a',
          rows: { mode: 'fixed', count: 100 },
          columns: [id(), newColumn('n', { kind: 'integer', min: 1, max: 100 }, { unique: true })],
        },
      ]),
    );
    expect(new Set(column(dataset, 'a', 'n')).size).toBe(100);
  });

  it('writes nulls at about the requested share', () => {
    const dataset = generate(
      withTables([
        {
          name: 'a',
          rows: { mode: 'fixed', count: 2000 },
          columns: [
            id(),
            newColumn(
              'x',
              { kind: 'integer', min: 1, max: 9 },
              { nullable: true, nullPercent: 30 },
            ),
          ],
        },
      ]),
    );
    const nulls = column(dataset, 'a', 'x').filter((value) => value === null).length;
    expect(nulls / 2000).toBeGreaterThan(0.25);
    expect(nulls / 2000).toBeLessThan(0.35);
  });

  it('draws dates, datetimes and decimals inside their ranges', () => {
    const dataset = generate(
      withTables([
        {
          name: 'a',
          rows: { mode: 'fixed', count: 500 },
          columns: [
            id(),
            newColumn('d', { kind: 'date', from: '2025-01-30', to: '2025-02-02' }),
            newColumn('t', { kind: 'datetime', from: '2025-01-01', to: '2025-01-01' }),
            newColumn('m', { kind: 'decimal', min: 1.5, max: 2, decimals: 1 }),
          ],
        },
      ]),
    );
    expect(new Set(column(dataset, 'a', 'd'))).toEqual(
      new Set(['2025-01-30', '2025-01-31', '2025-02-01', '2025-02-02']),
    );
    for (const value of column(dataset, 'a', 't'))
      expect(value).toMatch(/^2025-01-01T\d\d:\d\d:\d\dZ$/);
    expect(new Set(column(dataset, 'a', 'm'))).toEqual(new Set([1.5, 1.6, 1.7, 1.8, 1.9, 2]));
  });

  it('puts the Vietnamese family name first', () => {
    const dataset = generate(
      withTables([
        {
          name: 'a',
          rows: { mode: 'fixed', count: 50 },
          columns: [id(), newColumn('n', { kind: 'fullName' })],
        },
      ]),
    );
    const vi = generate({
      ...withTables([
        {
          name: 'a',
          rows: { mode: 'fixed', count: 50 },
          columns: [id(), newColumn('n', { kind: 'fullName' })],
        },
      ]),
      options: { seed: 7, locale: 'vi' },
    });
    const families = [
      'Nguyễn',
      'Trần',
      'Lê',
      'Phạm',
      'Hoàng',
      'Huỳnh',
      'Phan',
      'Vũ',
      'Võ',
      'Đặng',
      'Bùi',
      'Đỗ',
      'Hồ',
      'Ngô',
      'Dương',
      'Lý',
    ];
    const startsWithFamily = column(vi, 'a', 'n').filter((name) =>
      families.some((family) => String(name).startsWith(`${family} `)),
    ).length;
    expect(startsWithFamily).toBeGreaterThan(30);
    expect(column(dataset, 'a', 'n')).not.toEqual(column(vi, 'a', 'n'));
  });

  it('stops at the cell limit before generating values', () => {
    const big = withTables([
      {
        name: 'a',
        rows: { mode: 'fixed', count: 50_001 },
        columns: [id(), newColumn('x', { kind: 'boolean' })],
      },
    ]);
    expect(errorCode(() => generate(big))).toBe('TOO_MANY_CELLS');
    const exact = withTables([
      {
        name: 'a',
        rows: { mode: 'fixed', count: 50_000 },
        columns: [id(), newColumn('x', { kind: 'boolean' })],
      },
    ]);
    expect(generate(exact).tables[0].rows).toHaveLength(50_000);
  });

  it('reports schema issues and exhausted unique values', () => {
    const invalid = withTables([
      { name: 'a', rows: { mode: 'fixed', count: 1 }, columns: [newColumn('x', { kind: 'uuid' })] },
    ]);
    expect(errorCode(() => generate(invalid))).toBe('INVALID_SCHEMA');
    const exhausted: MockDataRequest = {
      ...withTables([
        { name: 'p', rows: { mode: 'fixed', count: 2 }, columns: [id()] },
        {
          name: 'c',
          rows: { mode: 'perParent', column: 'p_id', min: 1, max: 1 },
          columns: [
            id(),
            newColumn('p_id', { kind: 'foreignKey', table: 'p' }),
            newColumn('n', { kind: 'constant', value: 'x' }, { unique: true }),
          ],
        },
      ]),
    };
    expect(errorCode(() => generate(exhausted))).toBe('UNIQUE_EXHAUSTED');
  });
});
