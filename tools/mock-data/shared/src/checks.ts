import { parentTables } from '#/order.ts';
import type { Column, ColumnType, Schema, Table } from '#/schema.ts';

export type IssueCode =
  | 'DUPLICATE_TABLE'
  | 'DUPLICATE_COLUMN'
  | 'PRIMARY_KEY_COUNT'
  | 'PRIMARY_KEY_FLAGS'
  | 'UNKNOWN_TABLE'
  | 'SELF_REFERENCE_NOT_NULLABLE'
  | 'REFERENCE_CYCLE'
  | 'PER_PARENT_COLUMN'
  | 'INVALID_RANGE'
  | 'UNIQUE_TOO_FEW_VALUES'
  | 'UNIQUE_PARENT_TOO_FEW';

export type Issue = {
  code: IssueCode;
  table: number;
  column?: number;
  field?: 'name' | 'rows' | 'type' | 'unique' | 'nullable';
};

const messages: Record<IssueCode, string> = {
  DUPLICATE_TABLE: 'another table has the same name',
  DUPLICATE_COLUMN: 'another column in this table has the same name',
  PRIMARY_KEY_COUNT: 'a table needs exactly one primary key column',
  PRIMARY_KEY_FLAGS: 'a primary key cannot be nullable',
  UNKNOWN_TABLE: 'the foreign key references a table that does not exist',
  SELF_REFERENCE_NOT_NULLABLE: 'a foreign key to its own table must be nullable',
  REFERENCE_CYCLE: 'foreign keys between tables form a cycle',
  PER_PARENT_COLUMN: 'per-parent rows need a foreign key column of this table to another table',
  INVALID_RANGE: 'the minimum is greater than the maximum',
  UNIQUE_TOO_FEW_VALUES: 'the column cannot hold this many unique values',
  UNIQUE_PARENT_TOO_FEW: 'there are fewer parent rows than unique child rows',
};

export function checkSchema(schema: Schema): Issue[] {
  const issues: Issue[] = [];
  const { tables } = schema;
  const seenTables = new Map<string, number>();
  tables.forEach((table, tableIndex) => {
    const key = table.name.toLowerCase();
    if (seenTables.has(key))
      issues.push({ code: 'DUPLICATE_TABLE', table: tableIndex, field: 'name' });
    else seenTables.set(key, tableIndex);
    checkTable(table, tableIndex, tables, issues);
  });
  checkCycles(tables, issues);
  return issues;
}

export function issueMessage(issue: Issue, schema: Schema): string {
  const table = schema.tables[issue.table];
  const column = issue.column === undefined ? undefined : table?.columns[issue.column];
  const where = column
    ? `Table "${table.name}", column "${column.name}"`
    : `Table "${table?.name ?? issue.table}"`;
  return `${where}: ${messages[issue.code]}.`;
}

export function valueRange(type: ColumnType): number | undefined {
  switch (type.kind) {
    case 'integer':
      return type.max - type.min + 1;
    case 'decimal': {
      const scale = 10 ** type.decimals;
      return Math.floor(type.max * scale) - Math.ceil(type.min * scale) + 1;
    }
    case 'date':
      return daysBetween(type.from, type.to) + 1;
    case 'datetime':
      return (daysBetween(type.from, type.to) + 1) * 86_400;
    case 'boolean':
      return 2;
    case 'constant':
      return 1;
    case 'enum':
      return new Set(type.values).size;
    default:
      return undefined;
  }
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function checkTable(table: Table, tableIndex: number, tables: Table[], issues: Issue[]) {
  const seenColumns = new Set<string>();
  let primaryKeys = 0;
  table.columns.forEach((column, columnIndex) => {
    const at = { table: tableIndex, column: columnIndex };
    const key = column.name.toLowerCase();
    if (seenColumns.has(key)) issues.push({ code: 'DUPLICATE_COLUMN', ...at, field: 'name' });
    seenColumns.add(key);
    if (column.type.kind === 'primaryKey') {
      primaryKeys += 1;
      if (column.nullable) issues.push({ code: 'PRIMARY_KEY_FLAGS', ...at, field: 'nullable' });
    }
    checkColumn(column, table, tables, issues, at);
  });
  if (primaryKeys !== 1) issues.push({ code: 'PRIMARY_KEY_COUNT', table: tableIndex });
  checkRows(table, tableIndex, tables, issues);
}

function checkColumn(
  column: Column,
  table: Table,
  tables: Table[],
  issues: Issue[],
  at: { table: number; column: number },
) {
  const { type } = column;
  if (type.kind === 'foreignKey') {
    const parent = tables.find((candidate) => candidate.name === type.table);
    if (!parent) issues.push({ code: 'UNKNOWN_TABLE', ...at, field: 'type' });
    if (type.table === table.name && !column.nullable) {
      issues.push({ code: 'SELF_REFERENCE_NOT_NULLABLE', ...at, field: 'nullable' });
    }
    const parentRows = parent?.rows.mode === 'fixed' ? parent.rows.count : undefined;
    const childRows = table.rows.mode === 'fixed' ? table.rows.count : undefined;
    const perParentMax =
      table.rows.mode === 'perParent' && table.rows.column === column.name ? table.rows.max : 0;
    const tooFewParents =
      parentRows !== undefined && childRows !== undefined && childRows > parentRows;
    if (column.unique && (tooFewParents || perParentMax > 1)) {
      issues.push({ code: 'UNIQUE_PARENT_TOO_FEW', ...at, field: 'unique' });
    }
    return;
  }
  if (hasInvalidRange(type)) {
    issues.push({ code: 'INVALID_RANGE', ...at, field: 'type' });
    return;
  }
  const range = valueRange(type);
  if (column.unique && range !== undefined && table.rows.mode === 'fixed') {
    if (table.rows.count > range)
      issues.push({ code: 'UNIQUE_TOO_FEW_VALUES', ...at, field: 'unique' });
  }
}

function hasInvalidRange(type: ColumnType): boolean {
  switch (type.kind) {
    case 'integer':
      return type.min > type.max;
    case 'decimal':
      return (valueRange(type) ?? 0) < 1;
    case 'date':
    case 'datetime':
      return type.from > type.to;
    case 'string':
      return type.minLength > type.maxLength;
    default:
      return false;
  }
}

function checkRows(table: Table, tableIndex: number, tables: Table[], issues: Issue[]) {
  if (table.rows.mode !== 'perParent') return;
  const { column: name, min, max } = table.rows;
  const column = table.columns.find((candidate) => candidate.name === name);
  const valid =
    column?.type.kind === 'foreignKey' &&
    column.type.table !== table.name &&
    tables.some(
      (candidate) => column.type.kind === 'foreignKey' && candidate.name === column.type.table,
    );
  if (!valid) issues.push({ code: 'PER_PARENT_COLUMN', table: tableIndex, field: 'rows' });
  if (min > max) issues.push({ code: 'INVALID_RANGE', table: tableIndex, field: 'rows' });
}

function checkCycles(tables: Table[], issues: Issue[]) {
  const parents = tables.map((table) => parentTables(table, tables));
  const reaches = (from: number, target: number): boolean => {
    const seen = new Set<number>();
    const stack = [...parents[from]];
    while (stack.length > 0) {
      const next = stack.pop() as number;
      if (next === target) return true;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...parents[next]);
    }
    return false;
  };
  tables.forEach((table, tableIndex) => {
    if (!reaches(tableIndex, tableIndex)) return;
    table.columns.forEach((column, columnIndex) => {
      if (column.type.kind !== 'foreignKey' || column.type.table === table.name) return;
      const reference = column.type.table;
      const parent = tables.findIndex((candidate) => candidate.name === reference);
      if (parent >= 0 && reaches(parent, tableIndex)) {
        issues.push({
          code: 'REFERENCE_CYCLE',
          table: tableIndex,
          column: columnIndex,
          field: 'type',
        });
      }
    });
  });
}
