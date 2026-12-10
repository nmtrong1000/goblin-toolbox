import { base, en, Faker, vi } from '@faker-js/faker';
import { checkSchema, issueMessage } from '#/checks.ts';
import type { Dataset, DatasetColumn, DatasetTable, Value } from '#/dataset.ts';
import { MockDataError } from '#/errors.ts';
import { insertOrder } from '#/order.ts';
import { limits, type Column, type MockDataRequest, type Table } from '#/schema.ts';
import { cellKind, columnSource, uniqueIndexSource, type ValueSource } from '#/values.ts';

type Plan = { count: number; parentOf?: number[] };

export function randomSeed(): number {
  return Math.floor(Math.random() * limits.maxSeed);
}

export function generate(request: MockDataRequest): Dataset {
  const { tables } = request.schema;
  const issues = checkSchema(request.schema);
  if (issues.length > 0) {
    throw new MockDataError('INVALID_SCHEMA', issueMessage(issues[0], request.schema));
  }
  const seed = request.options.seed ?? randomSeed();
  const faker = new Faker({
    locale: request.options.locale === 'vi' ? [vi, en, base] : [en, base],
  });
  faker.seed(seed);

  const { order } = insertOrder(tables);
  const plans = planRows(faker, tables, order);
  const cells = tables.reduce(
    (total, table, index) => total + plans[index].count * table.columns.length,
    0,
  );
  if (cells > limits.cells) {
    throw new MockDataError(
      'TOO_MANY_CELLS',
      `The schema would generate ${cells} cells; the limit is ${limits.cells}.`,
    );
  }

  const result: DatasetTable[] = tables.map((table) => ({
    name: table.name,
    columns: table.columns.map((column) => datasetColumn(column, tables)),
    rows: [],
  }));
  for (const index of order) {
    result[index].rows = fillTable(faker, tables, index, plans[index], result);
  }
  return { seed, tables: result, insertOrder: order };
}

function planRows(faker: Faker, tables: Table[], order: number[]): Plan[] {
  const plans: Plan[] = tables.map(() => ({ count: 0 }));
  for (const index of order) {
    const { rows } = tables[index];
    if (rows.mode === 'fixed') {
      plans[index] = { count: rows.count };
      continue;
    }
    const column = tables[index].columns.find((candidate) => candidate.name === rows.column);
    const parent = tables.findIndex(
      (candidate) => column?.type.kind === 'foreignKey' && candidate.name === column.type.table,
    );
    const parentOf: number[] = [];
    for (let parentRow = 0; parentRow < plans[parent].count; parentRow += 1) {
      const children = faker.number.int({ min: rows.min, max: rows.max });
      for (let child = 0; child < children; child += 1) parentOf.push(parentRow);
    }
    plans[index] = { count: parentOf.length, parentOf };
  }
  return plans;
}

function datasetColumn(column: Column, tables: Table[]): DatasetColumn {
  const { type } = column;
  if (type.kind === 'foreignKey') {
    const parent = tables.find((table) => table.name === type.table);
    const key = parent?.columns.find((candidate) => candidate.type.kind === 'primaryKey');
    const kind = key ? cellKind(key.type) : 'number';
    return { name: column.name, kind, decimals: 0, identity: false };
  }
  return {
    name: column.name,
    kind: cellKind(type),
    decimals: type.kind === 'decimal' ? type.decimals : 0,
    identity: type.kind === 'primaryKey' && type.strategy === 'increment',
  };
}

function fillTable(
  faker: Faker,
  tables: Table[],
  index: number,
  plan: Plan,
  result: DatasetTable[],
): Value[][] {
  const table = tables[index];
  const rows: Value[][] = Array.from({ length: plan.count }, () => []);
  const sources = table.columns.map((column) =>
    columnFiller(faker, tables, table, column, plan, result, rows),
  );
  for (let row = 0; row < plan.count; row += 1) {
    for (let column = 0; column < sources.length; column += 1) {
      rows[row][column] = sources[column](row);
    }
  }
  return rows;
}

function columnFiller(
  faker: Faker,
  tables: Table[],
  table: Table,
  column: Column,
  plan: Plan,
  result: DatasetTable[],
  rows: Value[][],
): (row: number) => Value {
  const { type } = column;
  if (type.kind === 'primaryKey') {
    const start = type.start ?? 1;
    return type.strategy === 'increment' ? (row) => start + row : () => faker.string.uuid();
  }
  if (type.kind !== 'foreignKey') {
    const source = columnSource(faker, table.name, column, plan.count);
    return () => source();
  }
  const where = `Table "${table.name}", column "${column.name}"`;
  const parentIndex = tables.findIndex((candidate) => candidate.name === type.table);
  const parentTable = tables[parentIndex];
  const keyColumn = parentTable.columns.findIndex(
    (candidate) => candidate.type.kind === 'primaryKey',
  );
  const nullable = column.nullable && column.nullPercent > 0;
  const nullDraw = () => nullable && faker.number.int({ min: 0, max: 99 }) < column.nullPercent;

  if (parentTable === table) {
    return (row) => {
      if (row === 0 || nullDraw()) return null;
      return rows[faker.number.int({ min: 0, max: row - 1 })][keyColumn];
    };
  }
  const parentRows = result[parentIndex].rows;
  if (table.rows.mode === 'perParent' && table.rows.column === column.name && plan.parentOf) {
    const parentOf = plan.parentOf;
    return (row) => parentRows[parentOf[row]][keyColumn];
  }
  if (parentRows.length === 0) {
    if (plan.count > 0 && !column.nullable) {
      throw new MockDataError('INVALID_SCHEMA', `${where}: the referenced table has no rows.`);
    }
    return () => null;
  }
  const pick: ValueSource = column.unique
    ? (() => {
        const next = uniqueIndexSource(faker, parentRows.length, () => {
          throw new MockDataError('UNIQUE_EXHAUSTED', `${where}: ran out of unique parent rows.`);
        });
        return () => parentRows[next()][keyColumn];
      })()
    : () => parentRows[faker.number.int({ min: 0, max: parentRows.length - 1 })][keyColumn];
  return () => (nullDraw() ? null : pick());
}
