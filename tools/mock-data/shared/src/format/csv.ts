import type { DatasetTable } from '#/dataset.ts';
import { cellText, visibleRows } from '#/format/cells.ts';

export function escapeCsv(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function formatCsvTable(table: DatasetTable, rowLimit?: number): string {
  const lines = [table.columns.map((column) => escapeCsv(column.name)).join(',')];
  for (const row of visibleRows(table, rowLimit)) {
    lines.push(
      table.columns
        .map((column, index) => {
          const value = row[index];
          return value === null ? '' : escapeCsv(cellText(value, column));
        })
        .join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}
