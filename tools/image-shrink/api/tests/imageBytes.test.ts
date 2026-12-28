import { describe, expect, it } from 'vitest';
import { hasTooManyScans, isAnimatedPng } from '#/services/imageBytes.ts';

function chunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  return Buffer.concat([length, Buffer.from(type), data, checksum]);
}

const png = (...chunks: Buffer[]) =>
  Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), ...chunks]);
const header = chunk('IHDR', Buffer.alloc(13));
const frames = (count: number) => chunk('acTL', Buffer.from([0, 0, 0, count, 0, 0, 0, 0]));
const pixels = chunk('IDAT', Buffer.alloc(4));

describe('isAnimatedPng', () => {
  it.each([
    ['two frames', png(header, frames(2), pixels), true],
    ['one frame', png(header, frames(1), pixels), false],
    ['no animation chunk', png(header, pixels), false],
    ['an animation chunk after the pixels', png(header, pixels, frames(2)), false],
    ['only a signature', png(), false],
    ['a length outside the file', png(Buffer.from('ffffffff49484452', 'hex'), frames(2)), false],
    ['a cut-off animation chunk', png(header, frames(2).subarray(0, 10)), false],
    ['chunks of length 0', png(...Array(5).fill(chunk('tEXt', Buffer.alloc(0)))), false],
  ])('with %s', (_name, bytes, animated) => {
    expect(isAnimatedPng(bytes)).toBe(animated);
  });
});

describe('hasTooManyScans', () => {
  const scans = (count: number) => Buffer.alloc(count * 5, Buffer.of(0xff, 0xda, 0, 2, 0));
  const jpeg = (...parts: Buffer[]) => Buffer.concat([Buffer.of(0xff, 0xd8), ...parts]);
  const end = Buffer.of(0xff, 0xd9);

  it.each([
    ['30 scans', jpeg(scans(30), end), false],
    ['31 scans', jpeg(scans(31), end), true],
    ['31 scans and no end marker', jpeg(scans(31)), true],
    ['scans of a thumbnail', jpeg(Buffer.of(0xff, 0xe1, 0, 157), scans(31), scans(1), end), false],
    ['scans after the end marker', jpeg(scans(1), end, scans(31)), false],
    ['fill bytes before a marker', jpeg(Buffer.of(0xff, 0xff), scans(31), end), true],
    [
      'a reserved marker with a false length',
      jpeg(Buffer.of(0xff, 2, 0xff, 0xff), scans(31)),
      true,
    ],
    ['a restart marker with a false length', jpeg(Buffer.of(0xff, 0xd0, 0xff, 0), scans(31)), true],
    ['a segment that is cut off', jpeg(scans(1), Buffer.of(0xff)), false],
  ])('with %s', (_name, bytes, tooMany) => {
    expect(hasTooManyScans(bytes)).toBe(tooMany);
  });
});
