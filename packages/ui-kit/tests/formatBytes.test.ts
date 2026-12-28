import { describe, expect, it } from 'vitest';
import { formatBytes } from '#/lib/formatBytes.ts';

describe('formatBytes', () => {
  it.each([
    [1023, '1,023 byte'],
    [1024, '1 kB'],
    [1536, '1.5 kB'],
    [1048575, '1,024 kB'],
    [1048576, '1 MB'],
  ])('formats %i bytes as %s', (bytes, text) => {
    expect(formatBytes(bytes, 'en')).toBe(text);
  });

  it('uses the number format of the locale', () => {
    expect(formatBytes(1536, 'vi')).toBe('1,5 kB');
  });
});
