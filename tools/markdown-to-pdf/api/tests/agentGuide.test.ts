import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { list, put } from '@vercel/blob';
import { defaultOptions } from '@goblin/tool-markdown-to-pdf-shared/options';
import app from '#/index.ts';
import { renderPdf } from '#/integrations/pdfRenderer.ts';

vi.mock('@vercel/blob', () => ({ del: vi.fn(), list: vi.fn(), put: vi.fn() }));
vi.mock('#/integrations/pdfRenderer.ts', () => ({ renderPdf: vi.fn() }));

const path = '/api/tools/markdown-to-pdf';
const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const example = JSON.parse(/## Example[\s\S]*?```json\n([\s\S]*?)```/.exec(guide)?.[1] ?? 'null');

describe('agent guide example', () => {
  beforeEach(() => {
    vi.mocked(renderPdf).mockResolvedValue(Uint8Array.from([37, 80, 68, 70]));
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false } as never);
    vi.mocked(put).mockResolvedValue({ url: 'https://blob.example/random.pdf' } as never);
  });

  it('is accepted by the API', async () => {
    const response = await request(app).post(path).send(example);

    expect(response.status, response.body.message).toBe(200);
    expect(response.body.url).toBe('https://blob.example/random.pdf');
  });

  it('is rejected with an unknown page size', async () => {
    const options = { ...example.options, pageSize: 'A9' };
    const response = await request(app)
      .post(path)
      .send({ ...example, options });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it('uses the default value of every option it sends', () => {
    expect(defaultOptions).toMatchObject(example.options);
  });

  it('sends the same options in the Run command', () => {
    const filter = /options: (\{.*\})\}' >/.exec(guide)?.[1] ?? 'null';

    expect(JSON.parse(filter.replace(/(\w+):/g, '"$1":'))).toEqual(example.options);
  });

  it.each(Object.entries<unknown>(example.options))('lists the default of %s', (name, value) => {
    const row = guide.split('\n').find((line) => line.startsWith(`| \`${name}\` |`));
    const values = typeof value === 'object' && value ? Object.values(value) : [value];
    const defaults = values.map((item) => `\`${item}\``).join(', ');

    expect(row?.endsWith(`| ${defaults} |`)).toBe(true);
  });
});
