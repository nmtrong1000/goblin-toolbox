import { strToU8, zipSync } from 'fflate';
import type { Dataset } from '#/dataset.ts';
import { MockDataError } from '#/errors.ts';
import { csvFiles, formatText } from '#/format/index.ts';
import { limits, type Output } from '#/schema.ts';

export type OutputFile = { fileName: string; contentType: string; body: string | Uint8Array };

export function utf8Length(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      index += 1;
    } else bytes += 3;
  }
  return bytes;
}

export function fileName(output: Output): string {
  if (output.format === 'sql') return `mock-data.${output.dialect}.sql`;
  if (output.format === 'csv') return 'mock-data.csv.zip';
  return `mock-data.${output.format}`;
}

export function contentType(output: Output): string {
  if (output.format === 'csv') return 'application/zip';
  return `application/${output.format}`;
}

export function assertSize(bytes: number) {
  if (bytes > limits.outputBytes) {
    throw new MockDataError(
      'OUTPUT_TOO_LARGE',
      `The output is ${bytes} bytes; the limit is ${limits.outputBytes}.`,
    );
  }
}

export function minifiedText(dataset: Dataset, output: Output): string {
  const text = formatText(dataset, output, { pretty: false });
  assertSize(utf8Length(text));
  return text;
}

export function toOutputFile(dataset: Dataset, output: Output): OutputFile {
  if (output.format !== 'csv') {
    return {
      fileName: fileName(output),
      contentType: contentType(output),
      body: minifiedText(dataset, output),
    };
  }
  const files = csvFiles(dataset);
  assertSize(files.reduce((total, file) => total + utf8Length(file.text), 0));
  const body = zipSync(Object.fromEntries(files.map((file) => [file.name, strToU8(file.text)])));
  return { fileName: fileName(output), contentType: contentType(output), body };
}
