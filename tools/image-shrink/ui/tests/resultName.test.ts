import { describe, expect, it } from 'vitest';
import { resultName } from '#/lib/resultName.ts';

describe('resultName', () => {
  it.each([
    ['photo.jpg', 'image/jpeg', 'photo-small.jpg'],
    ['photo.jpeg', 'image/jpeg', 'photo-small.jpeg'],
    ['photo.JPG', 'image/jpeg', 'photo-small.JPG'],
    ['photo.jpg', 'image/webp', 'photo-small.webp'],
    ['photo.png', 'image/jpeg', 'photo-small.jpg'],
    ['photo.webp', 'image/png', 'photo-small.png'],
    ['a.b.png', 'image/png', 'a.b-small.png'],
    ['photo', 'image/jpeg', 'photo-small.jpg'],
    ['.png', 'image/png', '.png-small.png'],
  ])('%s as %s is %s', (name, type, expected) => {
    expect(resultName(name, type)).toBe(expected);
  });
});
