import { describe, expect, it } from 'vitest';
import { errorKey, fileName, formatBytes } from '#/lib/result.ts';

describe('result helpers', () => {
  it('names the download after the format', () => {
    expect([fileName('png'), fileName('jpeg'), fileName('webp')]).toEqual([
      'screenshot.png',
      'screenshot.jpg',
      'screenshot.webp',
    ]);
  });

  it('formats a byte size for the locale', () => {
    expect(formatBytes(900, 'en')).toBe('900 B');
    expect(formatBytes(1_500, 'en')).toBe('1.5 KB');
    expect(formatBytes(2_250_000, 'vi')).toBe('2,3 MB');
  });

  it('falls back to INTERNAL_ERROR for an unknown code', () => {
    expect(errorKey('TARGET_NOT_FOUND')).toBe('errors.TARGET_NOT_FOUND');
    expect(errorKey('SOMETHING_NEW')).toBe('errors.INTERNAL_ERROR');
  });
});
