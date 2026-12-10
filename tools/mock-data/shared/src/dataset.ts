export type Value = string | number | boolean | null;

export type CellKind = 'number' | 'decimal' | 'boolean' | 'string' | 'date' | 'datetime';

export type DatasetColumn = { name: string; kind: CellKind; decimals: number; identity: boolean };

export type DatasetTable = { name: string; columns: DatasetColumn[]; rows: Value[][] };

export type Dataset = { seed: number; tables: DatasetTable[]; insertOrder: number[] };

export function rowCount(dataset: Dataset): number {
  return dataset.tables.reduce((total, table) => total + table.rows.length, 0);
}
