import { describe, expect, it } from 'vitest';
import { defaultForm, parseForm } from '#/lib/shrinkForm.ts';

describe('parseForm', () => {
  it('accepts the defaults', () => {
    expect(parseForm(defaultForm).options).toEqual({ maxEdge: 1568, format: 'keep', quality: 80 });
  });

  it('ignores the quality text when a PNG stays PNG', () => {
    const { options, invalid } = parseForm({ ...defaultForm, quality: 'abc' }, 'png');
    expect(options?.quality).toBe(80);
    expect(invalid.size).toBe(0);
  });

  it('names quality when a JPEG has a bad one', () => {
    const { options, invalid } = parseForm({ ...defaultForm, quality: 'abc' }, 'jpeg');
    expect(options).toBeUndefined();
    expect([...invalid]).toEqual(['quality']);
  });

  it('refuses a longest edge of 63', () => {
    expect([...parseForm({ ...defaultForm, maxEdge: '63' }).invalid]).toEqual(['maxEdge']);
  });
});
