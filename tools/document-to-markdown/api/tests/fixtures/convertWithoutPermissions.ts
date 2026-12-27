/* Run by privacy.test.ts with `node --permission`; the first two results prove the block works. */
import { readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { convertDocument } from '#/services/convert.ts';

function codeOf(error: unknown) {
  return error instanceof Error && 'code' in error ? error.code : undefined;
}

function tryWrite() {
  try {
    writeFileSync(new URL('blocked.txt', import.meta.url), '');
    return 'written';
  } catch (error) {
    return codeOf(error);
  }
}

const docx = readFileSync(new URL('report.docx', import.meta.url));
const result = {
  write: tryWrite(),
  network: await new Promise((resolve) => {
    connect(9, '127.0.0.1').on('error', (error) => resolve(codeOf(error)));
  }),
  html: await convertDocument({
    kind: 'html',
    body: Buffer.from('<p>Xin chào</p>'),
    charset: null,
  }),
  docx: await convertDocument({ kind: 'docx', body: docx, charset: null }),
};
process.stdout.write(JSON.stringify(result));
