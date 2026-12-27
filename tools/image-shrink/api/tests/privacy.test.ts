/*
 * libvips writes a large decoded image to TMPDIR when it needs random access, and Node cannot see
 * that write. TMPDIR is a missing folder here, so such a write makes the request fail. libvips reads
 * its limit for this once per process, so the proof that the trap works runs in a new process
 * without our limit. sharp's types do not have withGainMap() yet. syncBuiltinESMExports() lets the spies see named imports too.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import sharp from 'sharp';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import app from '#/index.ts';

declare module 'sharp' {
  interface Sharp {
    withGainMap(): Sharp;
  }
}

const flat = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#a64f35' } });

const uint24 = (value: number) => Buffer.of(value & 255, (value >> 8) & 255, value >> 16);

function webpChunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32LE(data.length);
  return Buffer.concat([Buffer.from(type), length, data]);
}

async function webpWithOneFrame(width: number, height: number) {
  const frame = (await flat(16, 16).webp().toBuffer()).subarray(12);
  const [left, top, frameWidth, frameHeight, duration] = [0, 0, 15, 15, 100].map(uint24);
  const animated = Buffer.of(2, 0, 0, 0);
  return webpChunk(
    'RIFF',
    Buffer.concat([
      Buffer.from('WEBP'),
      webpChunk('VP8X', Buffer.concat([animated, uint24(width - 1), uint24(height - 1)])),
      webpChunk('ANIM', Buffer.alloc(6)),
      webpChunk(
        'ANMF',
        Buffer.concat([left, top, frameWidth, frameHeight, duration, Buffer.of(0), frame]),
      ),
    ]),
  );
}

const large = () => flat(10_000, 5000).withMetadata({ orientation: 6 });
const images = {
  'a turned PNG': () => large().png().toBuffer(),
  'a progressive JPEG': () => large().jpeg({ progressive: true }).toBuffer(),
  'an Ultra HDR JPEG': () => flat(10_000, 5000).withGainMap().jpeg().toBuffer(),
  'a WebP animation of one frame': () => webpWithOneFrame(10_000, 5000),
};

const decodeInNewProcess = `
  import sharp from 'sharp';
  const image = Buffer.concat(await process.stdin.toArray());
  await sharp(image).resize(4096).toBuffer();
`;

async function errorOfNewProcess(image: Buffer) {
  const { VIPS_DISC_THRESHOLD: _removed, ...env } = process.env;
  const child = spawn(process.execPath, ['--input-type=module', '-e', decodeInNewProcess], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env,
  });
  child.stdin.end(image);
  return text(child.stderr);
}

beforeAll(() => {
  process.env.TMPDIR = '/missing-folder';
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  syncBuiltinESMExports();
});

const shrink = (image: Buffer) =>
  request(app).post('/api/tools/image-shrink?maxEdge=4096').send(image);

describe('privacy', { timeout: 30_000 }, () => {
  it.each(['an Ultra HDR JPEG', 'a WebP animation of one frame'] as const)(
    'would notice that libvips writes %s to disk by default',
    async (name) => {
      expect(await errorOfNewProcess(await images[name]())).toContain(
        'unable to write to "/missing-folder/',
      );
    },
  );

  it.each(Object.entries(images))('keeps %s in memory', async (_name, create) => {
    expect((await shrink(await create())).status).toBe(200);
  });

  it('writes no file and calls no other service in 10 requests', async () => {
    const image = await flat(200, 100).png().toBuffer();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const writes = [
      vi.spyOn(fs, 'open'),
      vi.spyOn(fs, 'openSync'),
      vi.spyOn(fs, 'writeFile'),
      vi.spyOn(fs, 'writeFileSync'),
      vi.spyOn(fs, 'appendFile'),
      vi.spyOn(fs, 'appendFileSync'),
      vi.spyOn(fs, 'createWriteStream'),
      vi.spyOn(fs.promises, 'open'),
      vi.spyOn(fs.promises, 'writeFile'),
      vi.spyOn(fs.promises, 'appendFile'),
    ];
    syncBuiltinESMExports();
    for (let count = 0; count < 10; count += 1) {
      expect((await shrink(image)).status).toBe(200);
    }

    for (const write of writes) expect(write).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('has no storage package', async () => {
    const packageJson = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8'),
    );

    expect(Object.keys(packageJson.dependencies)).toEqual([
      '@goblin/server-kit',
      '@goblin/tool-image-shrink-shared',
      'express',
      'sharp',
    ]);
  });
});
