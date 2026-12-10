import type { Dataset, DatasetTable } from '#/dataset.ts';
import { cellText, visibleRows, type FormatOptions } from '#/format/cells.ts';
import type { XmlColumns } from '#/schema.ts';

const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const xsi = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function formatXml(dataset: Dataset, columns: XmlColumns, options: FormatOptions): string {
  const { pretty } = options;
  const line = (depth: number, text: string) => (pretty ? `\n${'  '.repeat(depth)}${text}` : text);
  const root = columns === 'elements' ? `<dataset ${xsi}>` : '<dataset>';
  const parts = [declaration, line(0, root)];
  for (const table of dataset.tables) {
    const rows = visibleRows(table, options.rowLimit);
    if (rows.length === 0) {
      parts.push(line(1, `<${table.name}></${table.name}>`));
      continue;
    }
    parts.push(line(1, `<${table.name}>`));
    for (const row of rows) {
      if (columns === 'attributes') parts.push(line(2, attributeRow(table, row)));
      else parts.push(...elementRow(table, row, line));
    }
    parts.push(line(1, `</${table.name}>`));
  }
  parts.push(line(0, '</dataset>'));
  return parts.join('');
}

function attributeRow(table: DatasetTable, row: DatasetTable['rows'][number]): string {
  const attributes = table.columns
    .map((column, index) => {
      const value = row[index];
      return value === null ? '' : ` ${column.name}="${escapeXml(cellText(value, column))}"`;
    })
    .join('');
  return `<row${attributes}/>`;
}

function elementRow(
  table: DatasetTable,
  row: DatasetTable['rows'][number],
  line: (depth: number, text: string) => string,
): string[] {
  const cells = table.columns.map((column, index) => {
    const value = row[index];
    if (value === null) return line(3, `<${column.name} xsi:nil="true"/>`);
    return line(3, `<${column.name}>${escapeXml(cellText(value, column))}</${column.name}>`);
  });
  return [line(2, '<row>'), ...cells, line(2, '</row>')];
}
