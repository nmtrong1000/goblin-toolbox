import type { Table } from '#/schema.ts';

export type InsertOrder = { order: number[]; blocked: number[] };

export function parentTables(table: Table, tables: Table[]): number[] {
  const parents = new Set<number>();
  for (const column of table.columns) {
    if (column.type.kind !== 'foreignKey' || column.type.table === table.name) continue;
    const reference = column.type.table;
    const index = tables.findIndex((candidate) => candidate.name === reference);
    if (index >= 0) parents.add(index);
  }
  return [...parents];
}

export function insertOrder(tables: Table[]): InsertOrder {
  const parents = tables.map((table) => parentTables(table, tables));
  const placed = new Set<number>();
  const order: number[] = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (let index = 0; index < tables.length; index += 1) {
      if (placed.has(index) || !parents[index].every((parent) => placed.has(parent))) continue;
      placed.add(index);
      order.push(index);
      progress = true;
      break;
    }
  }
  const blocked = tables.map((_, index) => index).filter((index) => !placed.has(index));
  return { order, blocked };
}
