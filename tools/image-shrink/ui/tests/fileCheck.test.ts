import { describe, expect, it } from 'vitest';
import { checkFile } from '#/lib/fileCheck.ts';

function jpeg(size: number) {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff]);
  return new File([bytes], 'photo.jpg');
}

describe('checkFile', () => {
  it('accepts a file of exactly 4,400,000 bytes', async () => {
    expect(await checkFile(jpeg(4_400_000))).toEqual({ ok: true, type: 'jpeg' });
  });

  it('refuses a file of 4,400,001 bytes as too large', async () => {
    expect(await checkFile(jpeg(4_400_001))).toEqual({ ok: false, reason: 'tooLarge' });
  });

  it('refuses text with an image name', async () => {
    const file = new File(['just some notes'], 'notes.png', { type: 'image/png' });
    expect(await checkFile(file)).toEqual({ ok: false, reason: 'notImage' });
  });

  it('refuses an empty file', async () => {
    expect(await checkFile(new File([], 'empty.png'))).toEqual({ ok: false, reason: 'notImage' });
  });
});
