import type { Dataset } from '#/dataset.ts';
import type { FormatOptions } from '#/format/cells.ts';
import { formatCsvTable } from '#/format/csv.ts';
import { formatJson } from '#/format/json.ts';
import { formatSql } from '#/format/sql.ts';
import { formatXml } from '#/format/xml.ts';
import type { Output } from '#/schema.ts';

export { isCut } from '#/format/cells.ts';
export type { FormatOptions } from '#/format/cells.ts';

export function formatText(
  dataset: Dataset,
  output: Output,
  options: FormatOptions & { csvTable?: number },
): string {
  switch (output.format) {
    case 'json':
      return formatJson(dataset, options);
    case 'xml':
      return formatXml(dataset, output.columns, options);
    case 'sql':
      return formatSql(dataset, output.dialect, options);
    case 'csv': {
      const table = dataset.tables[options.csvTable ?? 0];
      return table ? formatCsvTable(table, options.rowLimit) : '';
    }
  }
}

export function csvFiles(dataset: Dataset): { name: string; text: string }[] {
  return dataset.tables.map((table) => ({
    name: `${table.name}.csv`,
    text: formatCsvTable(table),
  }));
}
