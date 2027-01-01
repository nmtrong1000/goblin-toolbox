import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '#/index.ts';

const path = '/api/tools/screenshot';
const url = 'https://example.com/';

describe('Screenshot API', () => {
  it('returns its health', async () => {
    const response = await request(app).get(`${path}/health`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', service: 'screenshot' });
  });

  it('lists the presets first, then every device with its size', async () => {
    const response = await request(app).get(`${path}/devices`);

    expect(response.status).toBe(200);
    expect(response.body.devices.slice(0, 3)).toEqual([
      { name: 'desktop', width: 1280, height: 800, scale: 1 },
      { name: 'tablet', width: 768, height: 1024, scale: 2 },
      { name: 'mobile', width: 390, height: 844, scale: 3 },
    ]);
    expect(response.body.devices).toContainEqual({
      name: 'iPhone 15 Pro',
      width: 393,
      height: 659,
      scale: 3,
    });
    expect(response.body.devices.length).toBeGreaterThan(100);
  });

  it.each([
    ['clip.x', { clip: { x: -1, y: 0, width: 1, height: 1 } }],
    ['url', { url: 'https://user:SECRET@example.com/' }],
    ['device', { device: 'SECRET phone' }],
    ['device', { device: 'constructor' }],
    ['device', { device: '__proto__' }],
  ])('names %s in a bad request %#', async (field, change) => {
    const response = await request(app)
      .post(path)
      .send(JSON.parse(JSON.stringify({ url, ...change })));

    expect(response.status).toBe(400);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain(` ${field}: `);
    expect(response.body.message).not.toMatch(/SECRET|constructor|__proto__/);
  });
});
