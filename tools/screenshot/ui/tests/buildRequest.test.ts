import { describe, expect, it } from 'vitest';
import { buildRequest, invalidFields } from '#/lib/buildRequest.ts';
import { type FormValues, initialValues } from '#/lib/form.ts';

const url = 'https://example.com/';
const values = (patch: Partial<FormValues> = {}): FormValues => ({
  ...initialValues,
  url,
  ...patch,
});

describe('buildRequest', () => {
  it('sends only the url, device and format by default', () => {
    expect(buildRequest(values())).toEqual({ url, device: 'desktop', format: 'png' });
  });

  it('adds https to a URL without a scheme and keeps a given scheme', () => {
    expect(buildRequest(values({ url: ' example.com ' })).url).toBe('https://example.com');
    expect(buildRequest(values({ url: 'http://example.com' })).url).toBe('http://example.com');
    expect(buildRequest(values({ url: '' })).url).toBe('');
  });

  it('sends each capture mode with only its own fields', () => {
    const filled = { selector: '#a', x: '1', y: '2', clipWidth: '3', clipHeight: '4' };
    const base = { url, device: 'desktop', format: 'png' };
    expect(buildRequest(values({ ...filled, target: 'screen' }))).toEqual(base);
    expect(buildRequest(values({ ...filled, target: 'fullPage' }))).toEqual({
      ...base,
      fullPage: true,
    });
    expect(buildRequest(values({ ...filled, target: 'section' }))).toEqual({
      ...base,
      selector: '#a',
    });
    expect(buildRequest(values({ ...filled, target: 'area' }))).toEqual({
      ...base,
      clip: { x: 1, y: 2, width: 3, height: 4 },
    });
  });

  it('sends a listed device by name', () => {
    expect(buildRequest(values({ device: 'other', otherDevice: 'iPhone 15' })).device).toBe(
      'iPhone 15',
    );
  });

  it('sends a custom size instead of a device', () => {
    expect(
      buildRequest(values({ device: 'custom', width: '1440', height: '900', scale: '2' })),
    ).toEqual({ url, width: 1440, height: 900, scale: 2, format: 'png' });
  });

  it('sends quality for JPEG and WebP and a delay only when set', () => {
    expect(buildRequest(values({ format: 'jpeg', quality: '60', delay: '500' }))).toMatchObject({
      format: 'jpeg',
      quality: 60,
      delay: 500,
    });
    expect(buildRequest(values({ delay: '0' }))).not.toHaveProperty('delay');
  });
});

describe('invalidFields', () => {
  it('accepts the defaults with a URL', () => {
    expect(invalidFields(values())).toEqual([]);
  });

  it('names the fields that the schema refuses', () => {
    expect(invalidFields(values({ url: '' }))).toEqual(['url']);
    expect(invalidFields(values({ device: 'custom', width: '', height: '9999' }))).toEqual([
      'width',
      'height',
    ]);
    expect(invalidFields(values({ target: 'section' }))).toEqual(['selector']);
    expect(invalidFields(values({ target: 'area', x: '', clipWidth: '0' }))).toEqual([
      'x',
      'clipWidth',
    ]);
    expect(invalidFields(values({ delay: '9000' }))).toEqual(['delay']);
  });

  it('asks for a device name when Other is chosen', () => {
    expect(invalidFields(values({ device: 'other' }))).toEqual(['otherDevice']);
  });
});
