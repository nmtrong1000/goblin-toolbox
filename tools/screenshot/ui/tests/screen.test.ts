import { describe, expect, it } from 'vitest';
import { initialValues } from '#/lib/form.ts';
import { frameKind, screenOf } from '#/lib/screen.ts';

const desktop = { width: 1280, height: 800, scale: 1 };

describe('screenOf', () => {
  it('knows the presets without the device list and other devices from it', () => {
    const iphone = { name: 'iPhone 15', width: 393, height: 659, scale: 3 };

    expect(screenOf(initialValues)).toEqual(desktop);
    expect(screenOf({ ...initialValues, device: 'mobile' })).toMatchObject({ width: 390 });
    expect(screenOf({ ...initialValues, device: 'iPhone 15' }, [iphone])).toEqual(iphone);
  });

  it('uses the desktop value for a custom number that is not valid yet', () => {
    const values = { ...initialValues, device: 'custom', width: '1', height: '900', scale: '' };

    expect(screenOf(values)).toEqual({ width: 1280, height: 900, scale: 1 });
  });
});

describe('frameKind', () => {
  it.each([
    [390, 844, 'phone'],
    [844, 390, 'phone'],
    [768, 1024, 'tablet'],
    [1024, 768, 'tablet'],
    [1280, 800, 'desktop'],
  ])('draws %s x %s as a %s', (width, height, kind) => {
    expect(frameKind({ width, height, scale: 1 })).toBe(kind);
  });
});
