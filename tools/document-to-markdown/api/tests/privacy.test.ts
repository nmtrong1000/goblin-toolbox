/*
 * The second test runs the service in a Node process whose permission model refuses every file
 * write and every network call, in child processes too. A conversion that needs either would fail.
 * This says nothing about PDF: a native library does not run under the permission model.
 */
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { documentContentTypes } from '@goblin/tool-document-to-markdown-shared/document';
import app from '#/index.ts';

const { docx, html, pdf } = documentContentTypes;
const marker = 'PRIVATE-MARKER';
const report = unzipSync(await readFile(new URL('fixtures/report.docx', import.meta.url)));
const document = strFromU8(report['word/document.xml']!);
const docxWith = (xml: string) =>
  Buffer.from(zipSync({ ...report, 'word/document.xml': strToU8(xml) }));

it.each([
  ['html', 'an HTML file', Buffer.from(`<p>${marker}</p>`), html, 200],
  ['docx', 'a DOCX file', docxWith(document.replace('Mục ba', marker)), docx, 200],
  ['docx', 'a broken DOCX file', docxWith(`<w:document><${marker}`), docx, 400],
  ['pdf', 'a broken PDF file', Buffer.from(`%PDF-1.4 ${marker}`), pdf, 400],
  [undefined, 'an unknown type', Buffer.from(marker), `text/${marker}`, 415],
])('logs only metadata of %s: %s', async (kind, _case, body, contentType, status) => {
  const lines: string[] = [];
  const record = (chunk: string | Uint8Array) => lines.push(String(chunk)) > 0;
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(record);
  const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(record);
  const response = await request(app)
    .post('/api/tools/document-to-markdown')
    .set('content-type', contentType)
    .serialize((value) => value)
    .send(body);
  stdout.mockRestore();
  stderr.mockRestore();

  expect(response.status).toBe(status);
  expect(lines.join('')).not.toContain(marker);
  if (status !== 200) expect(response.text).not.toContain(marker);
  const entry = lines
    .map((line) => JSON.parse(line))
    .find(({ event }) => event === 'document_to_markdown_convert');
  expect(entry).toEqual({
    level: 'info',
    event: 'document_to_markdown_convert',
    requestId: response.headers['x-request-id'],
    kind,
    inputBytes: body.length,
    outputBytes: status === 200 ? Buffer.byteLength(response.text) : 0,
    durationMs: expect.any(Number),
    status,
    code: status === 200 ? undefined : response.body.code,
  });
});

it('converts HTML and DOCX without writing a file or using the network', async () => {
  const script = fileURLToPath(new URL('fixtures/convertWithoutPermissions.ts', import.meta.url));
  const { stdout } = await promisify(execFile)(process.execPath, [
    '--permission',
    '--allow-fs-read=*',
    '--allow-child-process',
    '--allow-worker',
    script,
  ]);

  expect(JSON.parse(stdout)).toEqual({
    write: 'ERR_ACCESS_DENIED',
    network: 'ERR_ACCESS_DENIED',
    html: 'Xin chào',
    docx: expect.stringContaining('# Báo cáo quý 4'),
  });
});
