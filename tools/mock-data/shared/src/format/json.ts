import type { Dataset, Value } from '#/dataset.ts';
import { visibleRows, type FormatOptions } from '#/format/cells.ts';

export function formatJson(dataset: Dataset, options: FormatOptions): string {
  const document: Record<string, Record<string, Value>[]> = {};
  for (const table of dataset.tables) {
    document[table.name] = visibleRows(table, options.rowLimit).map((row) => {
      const record: Record<string, Value> = {};
      table.columns.forEach((column, index) => {
        record[column.name] = row[index];
      });
      return record;
    });
  }
  return options.pretty ? JSON.stringify(document, null, 2) : JSON.stringify(document);
}
