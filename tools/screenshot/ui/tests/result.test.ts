import { describe, expect, it } from 'vitest';
import { baseName, errorKey, estimateParts, formatBytes, partName } from '#/lib/result.ts';

describe('result helpers', () => {
  it('names the download after the format', () => {
    const takenAt = new Date(2026, 0, 5, 9, 7, 3);
    const name = baseName('https://www.example.com/a?b=1', takenAt);
    expect(name).toBe('example.com-20260105-090703');
    expect(baseName('http://en.wikipedia.org:8080/', takenAt)).toMatch(/^en\.wikipedia\.org-/);
    expect(partName(name, 'jpeg')).toBe('example.com-20260105-090703.jpg');
    expect(partName(name, 'webp', 2)).toBe('example.com-20260105-090703-02.webp');
  });

  it('estimates the number of parts from the parts so far', () => {
    expect(estimateParts(1, 16_000, 75_756)).toBe(5);
    expect(estimateParts(4, 64_000, 75_756)).toBe(5);
    expect(estimateParts(5, 58_700, 75_756)).toBe(7);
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
