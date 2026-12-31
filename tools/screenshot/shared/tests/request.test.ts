import { describe, expect, it } from 'vitest';
import { screenshotRequestSchema } from '#/request.ts';

const url = 'https://example.com/';
const clip = { x: 0, y: 0, width: 10, height: 10 };
const size = { width: 400, height: 300 };

function firstPath(body: unknown) {
  const result = screenshotRequestSchema.safeParse(body);
  return result.success ? 'accepted' : result.error.issues[0].path.join('.');
}

describe('screenshot request', () => {
  it('fills in the defaults', () => {
    expect(screenshotRequestSchema.parse({ url })).toEqual({
      url,
      fullPage: false,
      offset: 0,
      delay: 0,
      format: 'png',
      quality: 80,
    });
  });

  it.each([
    ['width', { width: 320, height: 300 }],
    ['width', { width: 1920, height: 300 }],
    ['height', { width: 400, height: 200 }],
    ['height', { width: 400, height: 2000 }],
    ['scale', { ...size, scale: 1 }],
    ['scale', { ...size, scale: 2.625 }],
    ['scale', { ...size, scale: 3 }],
    ['quality', { quality: 1 }],
    ['quality', { quality: 100 }],
    ['delay', { delay: 5000 }],
    ['selector', { selector: 'x'.repeat(500) }],
    ['clip', { clip: { x: 0, y: 0, width: 1, height: 1 } }],
    ['offset', { fullPage: true, offset: 1_000_000 }],
    ['fullPage off next to a selector', { fullPage: false, selector: 'main' }],
    ['device', { device: 'iPhone 15 Pro' }],
    ['port', { url: 'http://example.com:8080/a?b=c#d' }],
  ])('accepts a valid %s', (_name, change) => {
    expect(firstPath({ url, ...change })).toBe('accepted');
  });

  it.each([
    ['url', { url: undefined }],
    ['url', { url: 'example.com' }],
    ['url', { url: 'ftp://example.com/' }],
    ['url', { url: 'file:///etc/passwd' }],
    ['url', { url: 'javascript:alert(1)' }],
    ['url', { url: 'https://user:pass@example.com/' }],
    ['url', { url: 'https://user@example.com/' }],
    ['url', { url: `https://example.com/${'a'.repeat(2048)}` }],
    ['width', { ...size, width: 319 }],
    ['width', { ...size, width: 1921 }],
    ['width', { ...size, width: 400.5 }],
    ['height', { ...size, height: 199 }],
    ['height', { ...size, height: 2001 }],
    ['scale', { ...size, scale: 0 }],
    ['scale', { ...size, scale: 0.99 }],
    ['scale', { ...size, scale: 3.01 }],
    ['scale', { ...size, scale: 4 }],
    ['height', { width: 400 }],
    ['width', { height: 400 }],
    ['width', { scale: 2 }],
    ['device', { device: 'mobile', width: 400 }],
    ['device', { device: 'mobile', ...size }],
    ['device', { device: 'mobile', scale: 2 }],
    ['offset', { offset: 1 }],
    ['offset', { fullPage: true, offset: -1 }],
    ['offset', { fullPage: true, offset: 1.5 }],
    ['offset', { fullPage: true, offset: 1_000_001 }],
    ['delay', { delay: -1 }],
    ['delay', { delay: 5001 }],
    ['quality', { quality: 0 }],
    ['quality', { quality: 101 }],
    ['format', { format: 'gif' }],
    ['selector', { selector: '' }],
    ['selector', { selector: 'x'.repeat(501) }],
    ['clip.x', { clip: { ...clip, x: -1 } }],
    ['clip.x', { clip: { ...clip, x: 0.5 } }],
    ['clip.y', { clip: { ...clip, y: -1 } }],
    ['clip.width', { clip: { ...clip, width: 0 } }],
    ['clip.height', { clip: { ...clip, height: 0 } }],
    ['selector', { fullPage: true, selector: 'main' }],
    ['clip', { fullPage: true, clip }],
    ['clip', { selector: 'main', clip }],
  ])('names %s in a bad request %#', (path, change) => {
    expect(firstPath({ url, ...change })).toBe(path);
  });

  it('rejects an unknown field', () => {
    expect(firstPath({ url, cookies: [] })).toBe('');
  });
});
