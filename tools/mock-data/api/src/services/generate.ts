import { generate } from '@goblin/tool-mock-data-shared/generate';
import { rowCount } from '@goblin/tool-mock-data-shared/dataset';
import { toOutputFile, type OutputFile } from '@goblin/tool-mock-data-shared/output';
import type { MockDataRequest } from '@goblin/tool-mock-data-shared/schema';

export type GeneratedFile = OutputFile & { rows: number; cells: number };

export function generateFile(request: MockDataRequest): GeneratedFile {
  const dataset = generate(request);
  const file = toOutputFile(dataset, request.output);
  const cells = dataset.tables.reduce(
    (total, table) => total + table.rows.length * table.columns.length,
    0,
  );
  return { ...file, rows: rowCount(dataset), cells };
}
