import { useMemo } from 'react';
import type { Dataset } from '@goblin/tool-mock-data-shared/dataset';
import { rowCount } from '@goblin/tool-mock-data-shared/dataset';
import { MockDataError } from '@goblin/tool-mock-data-shared/errors';
import { csvFiles, formatText, isCut } from '@goblin/tool-mock-data-shared/format';
import {
  assertSize,
  minifiedText,
  toOutputFile,
  utf8Length,
} from '@goblin/tool-mock-data-shared/output';
import { limits, type Output } from '@goblin/tool-mock-data-shared/schema';

export type OutputView =
  | { state: 'empty' }
  | { state: 'tooLarge' }
  | {
      state: 'ready';
      preview: string;
      copyText: string;
      bytes: number;
      rows: number;
      cut: boolean;
      file: () => ReturnType<typeof toOutputFile>;
    };

export function useOutput(
  dataset: Dataset | undefined,
  output: Output,
  csvTable: number,
): OutputView {
  return useMemo((): OutputView => {
    if (!dataset) return { state: 'empty' };
    try {
      const minified = output.format === 'csv' ? undefined : minifiedText(dataset, output);
      const csvBytes =
        output.format === 'csv'
          ? csvFiles(dataset).reduce((total, file) => total + utf8Length(file.text), 0)
          : 0;
      if (output.format === 'csv') assertSize(csvBytes);
      return {
        state: 'ready',
        preview: formatText(dataset, output, {
          pretty: true,
          rowLimit: limits.previewRows,
          csvTable,
        }),
        copyText: minified ?? formatText(dataset, output, { pretty: false, csvTable }),
        bytes: minified === undefined ? csvBytes : utf8Length(minified),
        rows: rowCount(dataset),
        cut: isCut(dataset, limits.previewRows),
        file: () => toOutputFile(dataset, output),
      };
    } catch (error) {
      if (error instanceof MockDataError && error.code === 'OUTPUT_TOO_LARGE')
        return { state: 'tooLarge' };
      throw error;
    }
  }, [dataset, output, csvTable]);
}
