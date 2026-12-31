import { describe, expect, it } from 'vitest';
import { compareSizes } from '#/lib/compareSizes.ts';

describe('compareSizes', () => {
  it.each([
    [1000, 380, '62%', 'smaller'],
    [1000, 1060, '6%', 'larger'],
    [1000, 1000, '0%', 'same'],
    [1000, 1004, '0%', 'same'],
  ])('from %d to %d bytes is %s %s', (before, after, percent, kind) => {
    expect(compareSizes(before, after, 'en')).toEqual({ percent, kind });
  });
});
