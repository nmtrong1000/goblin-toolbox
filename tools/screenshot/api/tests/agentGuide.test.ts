import { readFile } from 'node:fs/promises';
import { screenshotRequestSchema } from '@goblin/tool-screenshot-shared/request';
import { afterAll, describe, expect, it } from 'vitest';
import { openBrowser, send, startSite } from '#tests/fixtureSite.ts';

const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const example = JSON.parse(/## Example[\s\S]*?```json\n([\s\S]*?)```/.exec(guide)?.[1] ?? 'null');
const site = await startSite();

afterAll(async () => {
  await site.close();
  await (await openBrowser()).close();
});

describe('agent guide example', () => {
  it('matches the request schema', () => {
    expect(screenshotRequestSchema.safeParse(example).success).toBe(true);
  });

  it('is accepted by the API', async () => {
    const url = site.page('/', '<h1>Example</h1>');
    const response = await send(site.app(), { ...example, url });

    expect(response.status, response.body.message).toBe(200);
    expect(response.headers['content-type']).toBe(`image/${example.format}`);
  });
});
