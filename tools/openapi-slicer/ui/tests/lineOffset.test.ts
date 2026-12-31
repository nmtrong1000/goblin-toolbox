import { describe, expect, it } from 'vitest';
import { lineOffset } from '#/lib/lineOffset.ts';

describe('lineOffset', () => {
  it.each([
    [1, 0],
    [2, 2],
    [3, 3],
    [9, 3],
  ])('line %i starts at %i', (line, offset) => {
    expect(lineOffset('a\n\nbc', line)).toBe(offset);
  });
});
