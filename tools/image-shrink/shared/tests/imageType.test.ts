import { describe, expect, it } from 'vitest';
import { imageTypeOf } from '#/imageType.ts';

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : part,
    ),
  );

describe('imageTypeOf', () => {
  it.each([
    ['png', bytes([0x89], 'PNG\r\n', [0x1a], '\n', [0, 0, 0, 13])],
    ['jpeg', bytes([0xff, 0xd8, 0xff, 0xe1], 'rest')],
    ['webp', bytes('RIFF', [1, 2, 3, 4], 'WEBP')],
  ])('knows a %s file by its first bytes', (type, head) => {
    expect(imageTypeOf(head)).toBe(type);
  });

  it.each([
    ['a text file', bytes('Just notes, no image')],
    ['a GIF', bytes('GIF89a', [1, 0, 1, 0, 0, 0])],
    ['a WAV file, which is also RIFF', bytes('RIFF', [1, 2, 3, 4], 'WAVE')],
    ['a cut-off PNG signature', bytes([0x89], 'PN')],
    ['an empty file', bytes()],
  ])('refuses %s', (_name, head) => {
    expect(imageTypeOf(head)).toBeUndefined();
  });
});
