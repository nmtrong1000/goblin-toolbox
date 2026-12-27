import { describe, expect, it } from 'vitest';
import { shrinkOptionsSchema } from '#/options.ts';

const accepts = (query: Record<string, unknown>) => shrinkOptionsSchema.safeParse(query).success;

describe('shrinkOptionsSchema', () => {
  it('fills in the defaults', () => {
    expect(shrinkOptionsSchema.parse({})).toEqual({ maxEdge: 1568, format: 'keep', quality: 80 });
  });

  it('reads numbers from query text', () => {
    expect(shrinkOptionsSchema.parse({ maxEdge: '1000', format: 'webp', quality: '60' })).toEqual({
      maxEdge: 1000,
      format: 'webp',
      quality: 60,
    });
  });

  it.each([
    ['maxEdge', '63', false],
    ['maxEdge', '64', true],
    ['maxEdge', '4096', true],
    ['maxEdge', '4097', false],
    ['maxEdge', '100.5', false],
    ['maxEdge', '', false],
    ['maxEdge', ['100', '200'], false],
    ['quality', '0', false],
    ['quality', '1', true],
    ['quality', '100', true],
    ['quality', '101', false],
    ['format', 'gif', false],
    ['format', 'jpeg', true],
    ['maxedge', '100', false],
  ])('%s=%s is accepted: %s', (name, value, accepted) => {
    expect(accepts({ [name]: value })).toBe(accepted);
  });
});
