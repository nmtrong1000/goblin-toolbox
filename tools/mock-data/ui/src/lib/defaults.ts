import { newColumn } from '@goblin/tool-mock-data-shared/sample';
import type { Column, ColumnKind, ColumnType, Table } from '@goblin/tool-mock-data-shared/schema';

export const kindGroups: { group: string; kinds: ColumnKind[] }[] = [
  { group: 'keys', kinds: ['primaryKey', 'foreignKey'] },
  { group: 'numbers', kinds: ['integer', 'decimal', 'boolean'] },
  { group: 'dates', kinds: ['date', 'datetime'] },
  { group: 'text', kinds: ['string', 'enum', 'constant', 'uuid', 'sentence', 'paragraph'] },
  { group: 'people', kinds: ['fullName', 'firstName', 'lastName', 'email', 'phone', 'username'] },
  { group: 'places', kinds: ['address', 'city', 'country'] },
  { group: 'business', kinds: ['company', 'productName', 'url'] },
];

export function defaultType(kind: ColumnKind, tables: Table[], ownTable: string): ColumnType {
  switch (kind) {
    case 'primaryKey':
      return { kind, strategy: 'increment', start: 1 };
    case 'foreignKey':
      return { kind, table: tables.find((table) => table.name !== ownTable)?.name ?? ownTable };
    case 'integer':
      return { kind, min: 1, max: 1000 };
    case 'decimal':
      return { kind, min: 0, max: 1000, decimals: 2 };
    case 'date':
    case 'datetime':
      return { kind, from: '2024-01-01', to: '2025-12-31' };
    case 'string':
      return { kind, minLength: 8, maxLength: 16 };
    case 'enum':
      return { kind, values: ['red', 'green', 'blue'] };
    case 'constant':
      return { kind, value: '' };
    default:
      return { kind };
  }
}

export function freeName(prefix: string, taken: string[]): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let index = 1; ; index += 1) {
    const name = `${prefix}_${index}`;
    if (!used.has(name)) return name;
  }
}

export function newTable(tables: Table[]): Table {
  return {
    name: freeName(
      'table',
      tables.map((table) => table.name),
    ),
    rows: { mode: 'fixed', count: 10 },
    columns: [newColumn('id', { kind: 'primaryKey', strategy: 'increment', start: 1 })],
  };
}

export function addedColumn(table: Table): Column {
  return newColumn(
    freeName(
      'column',
      table.columns.map((column) => column.name),
    ),
    {
      kind: 'fullName',
    },
  );
}
