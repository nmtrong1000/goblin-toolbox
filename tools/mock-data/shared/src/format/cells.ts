import type { Dataset, DatasetColumn, DatasetTable, Value } from '#/dataset.ts';

export type FormatOptions = { pretty: boolean; rowLimit?: number };

export function cellText(value: Exclude<Value, null>, column: DatasetColumn): string {
  if (column.kind === 'decimal' && typeof value === 'number') return value.toFixed(column.decimals);
  return String(value);
}

export function visibleRows(table: DatasetTable, rowLimit?: number): Value[][] {
  return rowLimit === undefined ? table.rows : table.rows.slice(0, rowLimit);
}

export function isCut(dataset: Dataset, rowLimit: number): boolean {
  return dataset.tables.some((table) => table.rows.length > rowLimit);
}
