/* The limits are lowered here because the real ones need 30 seconds and larger files. */
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import { documentContentTypes } from '@goblin/tool-document-to-markdown-shared/document';
import app from '#/index.ts';

vi.setConfig({ testTimeout: 20_000 });
const limits = vi.hoisted(() => ({ timeoutMs: 3000, maxHeapMb: 64, maxMemoryMb: 800 }));
beforeEach(() => {
  limits.maxHeapMb = 64;
  limits.maxMemoryMb = 800;
});
vi.mock('#/integrations/conversion.ts', async (importOriginal) => {
  const { runConversion } = await importOriginal<typeof import('#/integrations/conversion.ts')>();
  return {
    runConversion: (job: Parameters<typeof runConversion>[0], options?: object) =>
      runConversion(job, { ...limits, ...options }),
  };
});

const post = (body: Buffer | string, type: string) =>
  request(app)
    .post('/api/tools/document-to-markdown')
    .set('content-type', type)
    .serialize((value) => value)
    .send(Buffer.from(body));

it('stops a slow conversion and answers other requests while it runs', async () => {
  let slowDone = false;
  const slow = post('<ul><li>a'.repeat(6000), documentContentTypes.html).then((response) => {
    slowDone = true;
    return response;
  });
  const quick = await post('<p>quick</p>', documentContentTypes.html);

  expect([quick.status, quick.text, slowDone]).toEqual([200, 'quick', false]);
  const response = await slow;
  expect([response.status, response.body.code]).toEqual([504, 'CONVERT_TIMEOUT']);
});

async function converterPids() {
  const { stdout } = await promisify(execFile)('ps', ['-axo', 'pid=,ppid=,command=']);
  return stdout
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([, parent, ...command]) =>
        Number(parent) === process.pid && command.includes('convert-document'),
    )
    .map(([pid]) => Number(pid));
}

function pdfWith(content: string, pageCount: number) {
  const stream = deflateSync(content);
  const kids = Array.from({ length: pageCount }, (_, i) => `${5 + i} 0 R`).join(' ');
  const page =
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1 3 0 R>>>>>>';
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Kids[${kids}]/Count ${pageCount}>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
    `<</Length ${stream.length}/Filter/FlateDecode>>\nstream\n${stream.toString('latin1')}\nendstream`,
    ...Array.from({ length: pageCount }, () => page),
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const end = `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${file.length}\n%%EOF`;
  return Buffer.from(
    `${file}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}${end}`,
    'latin1',
  );
}

const slowPdf = () => pdfWith(`BT /F1 12 Tf ${'(ab) Tj 1 0 Td '.repeat(200_000)}ET`, 1);

it('stops slow PDF files, also the ones that wait, and then converts the next one', async () => {
  const slow = await Promise.all([1, 2, 3, 4].map(() => post(slowPdf(), documentContentTypes.pdf)));
  const next = await post(
    pdfWith('BT /F1 12 Tf 50 700 Td (Next) Tj ET', 1),
    documentContentTypes.pdf,
  );

  expect(slow.map(({ status }) => status)).toEqual([504, 504, 504, 504]);
  expect([next.status, next.text]).toEqual([200, expect.stringContaining('Next')]);
});

it('refuses a small PDF that needs a lot of memory', async () => {
  limits.maxMemoryMb = 300;
  const response = await post(pdfWith('q '.repeat(500_000), 5), documentContentTypes.pdf);

  expect([response.status, response.body.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
});

it('runs two conversions at a time and leaves no process behind', async () => {
  const jobs = Promise.all([1, 2, 3, 4].map(() => post(slowPdf(), documentContentTypes.pdf)));
  await vi.waitFor(async () => expect(await converterPids()).toHaveLength(2), 2000);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(await converterPids()).toHaveLength(2);

  await jobs;
  await vi.waitFor(async () => expect(await converterPids()).toEqual([]), 1000);
});

it('stops the conversion when the client goes away', async () => {
  const lines: string[] = [];
  const stdout = vi
    .spyOn(process.stdout, 'write')
    .mockImplementation((chunk) => lines.push(String(chunk)) > 0);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const client = httpRequest({
    port: (server.address() as AddressInfo).port,
    path: '/api/tools/document-to-markdown',
    method: 'POST',
    headers: { 'content-type': documentContentTypes.pdf },
  });
  client.on('error', () => {});
  client.end(slowPdf());
  await vi.waitFor(async () => expect(await converterPids()).toHaveLength(1), 2000);
  client.destroy();
  await vi.waitFor(async () => expect(await converterPids()).toEqual([]), 1000);
  stdout.mockRestore();
  server.close();

  expect(lines.join('')).toContain('"status":499');
});

it('does not call a crash of the converter a problem of the file size', async () => {
  const { runConversion } = await import('#/integrations/conversion.ts');
  const crashed = runConversion({ kind: 'pdf', body: slowPdf(), charset: null });
  const failure = expect(crashed).rejects.toThrow('conversion process');
  await vi.waitFor(async () => expect(await converterPids()).toHaveLength(1), 2000);
  process.kill((await converterPids())[0]!, 'SIGSEGV');

  await failure;
});

it('refuses a DOCX that needs too much memory while JavaScript is busy', async () => {
  limits.maxHeapMb = 640;
  const report = unzipSync(await readFile(new URL('fixtures/report.docx', import.meta.url)));
  const document = strToU8(
    strFromU8(report['word/document.xml']!).replace(
      '<w:body>',
      `<w:body><w:p><w:r><w:t>a${' '.repeat(120_000_000)}</w:t></w:r></w:p>`,
    ),
  );
  const file = Buffer.from(zipSync({ ...report, 'word/document.xml': document }, { level: 1 }));
  const response = await post(file, documentContentTypes.docx);

  expect([response.status, response.body.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
});

const inHeap = (xml: string) =>
  strToU8(
    xml.replace('<w:body>', `<w:body>${'<w:p><w:r><w:t>a</w:t></w:r></w:p>'.repeat(400_000)}`),
  );
const outsideHeap = () => new Uint8Array(60_000_000).fill(32);

it.each([
  ['many paragraphs', inHeap],
  ['a very large unpacked part', outsideHeap],
])('refuses a DOCX with %s and keeps the service running', async (_case, change) => {
  const report = unzipSync(await readFile(new URL('fixtures/report.docx', import.meta.url)));
  const document = change(strFromU8(report['word/document.xml']!));
  const file = Buffer.from(zipSync({ ...report, 'word/document.xml': document }, { level: 1 }));
  limits.maxMemoryMb = 150;
  const response = await post(file, documentContentTypes.docx);
  const next = await post('<p>next</p>', documentContentTypes.html);

  expect([response.status, response.body.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
  expect(response.body.message).toMatch(/unpacked/);
  expect([next.status, next.text]).toEqual([200, 'next']);
});
