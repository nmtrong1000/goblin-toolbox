import { once } from 'node:events';
import http, { type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { crc32 } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shrinkOptionsSchema } from '@goblin/tool-image-shrink-shared/options';
import app from '#/index.ts';
import { shrinkImage } from '#/services/shrink.ts';

const flat = (width: number, height: number, background = '#a64f35') =>
  sharp({ create: { width, height, channels: 3, background } });

const noise = (width: number, height: number) =>
  sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } });

const animatedWebp = () =>
  sharp(randomBytes(20 * 40 * 3), { raw: { width: 20, height: 40, channels: 3, pageHeight: 20 } })
    .webp()
    .toBuffer();

function pngChunk(type: string, data: Buffer) {
  const content = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(content));
  return Buffer.concat([length, content, checksum]);
}

async function pngWithFrames(frames: number) {
  const png = await flat(100, 50).png().toBuffer();
  const afterHeader = 33;
  const data = Buffer.alloc(8);
  data.writeUInt32BE(frames);
  return Buffer.concat([
    png.subarray(0, afterHeader),
    pngChunk('acTL', data),
    png.subarray(afterHeader),
  ]);
}

const jpegSegment = (marker: number, data: Buffer) =>
  Buffer.concat([Buffer.from([0xff, marker, 0, data.length + 2]), data]);

function jpegWithScans(count: number, components = 1) {
  const quantization = jpegSegment(0xdb, Buffer.concat([Buffer.of(0), Buffer.alloc(64, 1)]));
  const ids = Array.from({ length: components }, (_, index) => index + 1);
  const progressiveFrame = jpegSegment(
    0xc2,
    Buffer.of(8, 0, 8, 0, 8, components, ...ids.flatMap((id) => [id, 0x11, 0])),
  );
  const huffman = jpegSegment(0xc4, Buffer.concat([Buffer.of(0, 1), Buffer.alloc(16)]));
  const scans = Array.from({ length: count }, (_, index) => [
    jpegSegment(0xda, Buffer.of(1, ids[index % components], 0, 0, 0, 0)),
    Buffer.of(0x7f),
  ]);
  return Buffer.concat([
    Buffer.of(0xff, 0xd8),
    quantization,
    progressiveFrame,
    huffman,
    ...scans.flat(),
    Buffer.of(0xff, 0xd9),
  ]);
}

const path = '/api/tools/image-shrink';
const shrink = (image: Buffer, query: Record<string, string | number> = {}) =>
  request(app).post(path).query(query).set('content-type', 'application/octet-stream').send(image);

async function sizeOf(image: Buffer) {
  const { format, width, height } = await sharp(image).metadata();
  return { format, width, height };
}

async function pixelAt(image: Buffer, left: number, top: number) {
  const pixel = await sharp(image).extract({ left, top, width: 1, height: 1 }).raw().toBuffer();
  return [...pixel];
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a smaller image', () => {
  it('shrinks a photo with the default options and removes its metadata', async () => {
    const photo = await flat(4000, 3000)
      .jpeg()
      .withExif({
        IFD0: { ImageDescription: 'secret-place' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 46/1 0/1' },
      })
      .toBuffer();
    expect(photo.includes('secret-place')).toBe(true);
    const response = await shrink(photo);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/jpeg');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(await sizeOf(response.body)).toEqual({ format: 'jpeg', width: 1568, height: 1176 });
    expect(response.body.length).toBeLessThan(photo.length);
    const { exif, icc, iptc, xmp } = await sharp(response.body).metadata();
    expect({ exif, icc, iptc, xmp }).toEqual({});
    expect(response.body.includes('secret-place')).toBe(false);
  });

  it('never makes an image larger', async () => {
    const response = await shrink(await flat(800, 600).png().toBuffer(), { maxEdge: 1568 });

    expect(response.status).toBe(200);
    expect(await sizeOf(response.body)).toEqual({ format: 'png', width: 800, height: 600 });
  });

  it('turns a photo the right way up', async () => {
    const stored = await flat(4000, 3000, 'white')
      .composite([{ input: await flat(1000, 1000, 'red').png().toBuffer(), left: 0, top: 0 }])
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const response = await shrink(stored, { maxEdge: 1000 });

    expect(response.status).toBe(200);
    expect(await sizeOf(response.body)).toEqual({ format: 'jpeg', width: 750, height: 1000 });
    const [red, green] = await pixelAt(response.body, 740, 10);
    expect(red).toBeGreaterThan(240);
    expect(green).toBeLessThan(15);
    for (const [left, top] of [
      [10, 10],
      [10, 990],
      [740, 990],
    ]) {
      expect((await pixelAt(response.body, left, top))[1]).toBeGreaterThan(240);
    }
  });

  it('converts to WebP with a size and a quality', async () => {
    const image = await flat(2000, 1000).png().toBuffer();
    const response = await shrink(image, { format: 'webp', maxEdge: 1000, quality: 60 });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/webp');
    expect(await sizeOf(response.body)).toEqual({ format: 'webp', width: 1000, height: 500 });
  });

  it.each(['jpeg', 'webp'])('uses the quality for %s', async (format) => {
    const image = await noise(200, 200).png().toBuffer();
    const low = await shrink(image, { format, quality: 1 });
    const high = await shrink(image, { format, quality: 100 });

    expect([low.status, high.status]).toEqual([200, 200]);
    expect(low.body.length).toBeLessThan(high.body.length);
  });

  it('keeps every color of a PNG at any quality', async () => {
    const image = await noise(100, 100).png().toBuffer();
    const response = await shrink(image, { quality: 1 });

    expect(response.status).toBe(200);
    expect(await sharp(response.body).raw().toBuffer()).toEqual(
      await sharp(image).raw().toBuffer(),
    );
  });

  it.each(['jpeg', 'png', 'webp'] as const)('writes and keeps %s', async (format) => {
    const converted = await shrink(await flat(80, 40).png().toBuffer(), { format });
    const kept = await shrink(await flat(80, 40).toFormat(format).toBuffer());

    for (const response of [converted, kept]) {
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe(`image/${format}`);
      expect((await sizeOf(response.body)).format).toBe(format);
    }
  });

  it('makes transparent parts white in a JPEG', async () => {
    const image = await sharp({
      create: { width: 20, height: 20, channels: 4, background: '#00000000' },
    })
      .png()
      .toBuffer();
    const response = await shrink(image, { format: 'jpeg' });

    expect(response.status).toBe(200);
    expect(await pixelAt(response.body, 10, 10)).toEqual([255, 255, 255]);
  });

  it('gives the same result for the same image and options', async () => {
    const image = await noise(300, 200).png().toBuffer();
    const [first, second] = [
      await shrink(image, { maxEdge: 100, format: 'webp' }),
      await shrink(image, { maxEdge: 100, format: 'webp' }),
    ];

    expect(first.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });
});

describe('options', () => {
  it.each([
    [64, 64],
    [4096, 4096],
  ])('accepts maxEdge=%i', async (maxEdge, width) => {
    const response = await shrink(await flat(5000, 100).png().toBuffer(), { maxEdge });

    expect(response.status).toBe(200);
    expect((await sizeOf(response.body)).width).toBe(width);
  });

  it.each([
    [{ maxEdge: 63 }, 'maxEdge: '],
    [{ maxEdge: 4097 }, 'maxEdge: '],
    [{ quality: 0 }, 'quality: '],
    [{ quality: 101 }, 'quality: '],
    [{ format: 'gif' }, 'format: '],
    [{ secretname: 1 }, 'query: Unknown field.'],
  ])('refuses %j', async (query, message) => {
    const response = await shrink(await flat(10, 10).png().toBuffer(), query);

    expect(response.status).toBe(400);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain(`The request is invalid. ${message}`);
    expect(response.body.message).not.toMatch(/secretname|"gif"/);
  });
});

describe('images that are refused', () => {
  const png = () => noise(100, 100).png().toBuffer();
  const cutOff = async (image: Promise<Buffer>) => {
    const bytes = await image;
    return bytes.subarray(0, Math.floor(bytes.length / 2));
  };

  it.each([
    ['a text file', async () => Buffer.from('Just notes'), 400, 'INVALID_IMAGE'],
    ['an empty body', async () => Buffer.alloc(0), 400, 'INVALID_IMAGE'],
    ['a GIF', () => flat(10, 10).gif().toBuffer(), 400, 'INVALID_IMAGE'],
    [
      'a PNG signature with random bytes',
      async () => Buffer.concat([(await png()).subarray(0, 8), randomBytes(2000)]),
      400,
      'INVALID_IMAGE',
    ],
    ['a cut-off PNG', () => cutOff(png()), 400, 'INVALID_IMAGE'],
    ['a cut-off JPEG', () => cutOff(noise(100, 100).jpeg().toBuffer()), 400, 'INVALID_IMAGE'],
    ['a cut-off WebP', () => cutOff(noise(100, 100).webp().toBuffer()), 400, 'INVALID_IMAGE'],
    ['an animated WebP', animatedWebp, 400, 'UNSUPPORTED_IMAGE'],
    ['an animated PNG', () => pngWithFrames(2), 400, 'UNSUPPORTED_IMAGE'],
    ['10,000 x 5,001 pixels', () => flat(10_000, 5001).png().toBuffer(), 413, 'IMAGE_TOO_LARGE'],
    [
      'a result above the limit',
      () => noise(1500, 1500).jpeg({ quality: 50 }).toBuffer(),
      413,
      'OUTPUT_TOO_LARGE',
    ],
  ])('refuses %s', async (_name, create, status, code) => {
    const response = await shrink(await create(), { format: 'png', maxEdge: 4096 });

    expect(response.body.code).toBe(code);
    expect(response.status).toBe(status);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.message).not.toMatch(/vips|buffer|libpng/i);
  });

  it('says how to get a result below the limit', async () => {
    const image = await noise(1500, 1500).jpeg({ quality: 50 }).toBuffer();
    const response = await shrink(image, { format: 'png' });

    expect(response.body.message).toBe(
      'The result is larger than 4,400,000 bytes. Use a smaller maxEdge, or format webp or jpeg.',
    );
  });

  it('accepts a PNG of exactly 50,000,000 pixels', async () => {
    const response = await shrink(await flat(10_000, 5000).png().toBuffer());

    expect(response.status).toBe(200);
    expect(await sizeOf(response.body)).toEqual({ format: 'png', width: 1568, height: 784 });
  });

  it('accepts a PNG with an animation chunk of one frame', async () => {
    expect((await shrink(await pngWithFrames(1))).status).toBe(200);
  });

  it('hides a failure that is not the fault of the image', async () => {
    const image = await flat(10, 10).png().toBuffer();
    vi.spyOn(sharp.prototype, 'toBuffer').mockRejectedValueOnce(new Error('library text'));
    const response = await shrink(image);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    });
  });
});

describe('the upload limit', () => {
  const tooLarge = { status: 413, code: 'PAYLOAD_TOO_LARGE' };

  it.each([
    ['of 4,400,001 bytes', { 'content-length': 4_400_001 }, 4_400_001],
    ['from content-length alone', { 'content-length': 4_400_001 }, 0],
    ['without content-length', { 'transfer-encoding': 'chunked' }, 4_400_001],
  ])('refuses an upload %s', async (_name, headers, bytes) => {
    const server = app.listen(0);
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const upload = http.request({ port, path, method: 'POST', headers });
    upload.on('error', () => {});
    upload.flushHeaders();
    if (bytes) upload.write(Buffer.alloc(bytes));
    const [response] = (await once(upload, 'response', {
      signal: AbortSignal.timeout(2000),
    })) as [IncomingMessage];
    const answer = JSON.parse(await text(response));
    upload.destroy();
    server.close();

    expect({ status: response.statusCode, code: answer.code }).toEqual(tooLarge);
  });
});

describe('the log line', () => {
  async function logOf(image: Buffer, query: Record<string, string | number>) {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const response = await shrink(image, query);
    const lines = write.mock.calls
      .map(([line]) => JSON.parse(String(line)))
      .filter((line) => line.event === 'image_shrink');
    write.mockRestore();
    return { lines, requestId: response.headers['x-request-id'], bytesOut: response.body.length };
  }
  const common = { level: 'info', event: 'image_shrink', durationMs: expect.any(Number) };

  it('has only metadata of a result', async () => {
    const image = await flat(200, 100).png().toBuffer();
    const { lines, requestId, bytesOut } = await logOf(image, { format: 'webp', maxEdge: 100 });

    expect(lines).toEqual([
      {
        ...common,
        requestId,
        formatIn: 'png',
        formatOut: 'webp',
        pixelsIn: 20_000,
        pixelsOut: 5000,
        bytesIn: image.length,
        bytesOut,
        status: 200,
      },
    ]);
  });

  it('has the code of a refused image and no content', async () => {
    const { lines, requestId } = await logOf(Buffer.from('secret-text'), {});

    expect(lines).toEqual([
      { ...common, requestId, bytesIn: 11, status: 400, code: 'INVALID_IMAGE' },
    ]);
  });

  it('is written for an unexpected failure too, without its text', async () => {
    const image = await flat(10, 10).png().toBuffer();
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    vi.spyOn(sharp.prototype, 'toBuffer').mockRejectedValueOnce(new Error('library text'));
    const { lines, requestId } = await logOf(image, {});

    expect(lines).toEqual([
      { ...common, requestId, bytesIn: image.length, status: 500, code: 'INTERNAL_ERROR' },
    ]);
  });

  it('has the code of a refused option and not its value', async () => {
    const { lines, requestId } = await logOf(Buffer.from('secret-text'), { format: 'secret' });

    expect(lines).toEqual([
      { ...common, requestId, bytesIn: 11, status: 400, code: 'INVALID_REQUEST' },
    ]);
  });
});

describe('shrinkImage', () => {
  const options = shrinkOptionsSchema.parse({});
  const codeOf = (image: Buffer) =>
    shrinkImage(image, options).then(
      () => 'accepted',
      (error) => error.code,
    );
  const photo = () =>
    flat(200, 100, '#ff0000')
      .withExif({ IFD0: { ImageDescription: 'secret-exif' } })
      .withIccProfile('p3');
  const insert = (image: Buffer, offset: number, part: Buffer) =>
    Buffer.concat([image.subarray(0, offset), part, image.subarray(offset)]);

  it.each([
    [
      'JPEG',
      async () =>
        insert(
          await photo().jpeg().toBuffer(),
          2,
          jpegSegment(0xfe, Buffer.from('secret-comment')),
        ),
    ],
    [
      'PNG',
      async () =>
        insert(
          await photo().png().toBuffer(),
          33,
          pngChunk('tEXt', Buffer.from('Comment\0secret-comment')),
        ),
    ],
  ])(
    'removes EXIF, comment and color profile of a %s and keeps its color',
    async (_type, create) => {
      const image = await create();
      const before = await sharp(image).metadata();
      expect([before.exif, before.icc]).toEqual([expect.any(Buffer), expect.any(Buffer)]);
      expect(image.includes('secret-comment')).toBe(true);
      const stored = await sharp(image, { ignoreIcc: true }).raw().toBuffer();
      expect(stored[0]).toBeLessThan(240);
      const result = await shrinkImage(image, options);

      const { exif, icc, comments } = await sharp(result.image).metadata();
      expect({ exif, icc, comments }).toEqual({});
      expect(result.image.includes('secret')).toBe(false);
      expect((await pixelAt(result.image, 50, 50))[0]).toBeGreaterThan(250);
    },
  );

  it.each([
    [65_535, 1, 'accepted'],
    [1, 65_535, 'accepted'],
    [65_536, 1, 'IMAGE_TOO_LARGE'],
    [1, 65_536, 'IMAGE_TOO_LARGE'],
  ])('answers %i x %i pixels with %s', async (width, height, code) => {
    expect(await codeOf(await flat(width, height).png().toBuffer())).toBe(code);
  });

  it.each([
    [30, 'accepted'],
    [31, 'INVALID_IMAGE'],
  ])('answers a JPEG of %i scans with %s', async (scans, code) => {
    expect(await codeOf(jpegWithScans(scans))).toBe(code);
  });

  it('refuses a JPEG with five color channels', async () => {
    expect(await codeOf(jpegWithScans(1, 5))).toBe('INVALID_IMAGE');
  });

  it('accepts a normal progressive JPEG', async () => {
    expect(await codeOf(await noise(300, 200).jpeg({ progressive: true }).toBuffer())).toBe(
      'accepted',
    );
  });

  it('decodes at most two images at a time and checks headers without waiting', async () => {
    const image = await flat(20, 10).png().toBuffer();
    const tooLarge = await flat(10_000, 5001).png().toBuffer();
    const toBuffer = sharp.prototype.toBuffer;
    let open = () => {};
    const gate = new Promise<void>((resolve) => (open = resolve));
    const decode = vi.spyOn(sharp.prototype, 'toBuffer').mockImplementation(async function (
      this: unknown,
      ...args: unknown[]
    ) {
      await gate;
      return toBuffer.apply(this, args);
    });
    const results = Promise.all([1, 2, 3].map(() => codeOf(image)));

    expect(await codeOf(tooLarge)).toBe('IMAGE_TOO_LARGE');
    await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(decode).toHaveBeenCalledTimes(2);
    open();
    expect(await results).toEqual(['accepted', 'accepted', 'accepted']);
  });
});
