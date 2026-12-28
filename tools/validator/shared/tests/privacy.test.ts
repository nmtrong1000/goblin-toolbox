import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { check } from '#/check.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('check', () => {
  it.each([
    [
      'json-schema',
      {
        kind: 'json-schema' as const,
        schema: '{"title":"PRIVATE-MARKER","type":"object"}',
        document: '"PRIVATE-MARKER"',
      },
    ],
    [
      'openapi',
      {
        kind: 'openapi' as const,
        document:
          'openapi: 3.1.0\ninfo: { title: PRIVATE-MARKER, version: 1 }\n? { a: PRIVATE-MARKER }\n: !PRIVATE-MARKER b\n',
      },
    ],
  ])('sends, stores and prints nothing for %s', (_kind, request) => {
    const calls = [
      vi.spyOn(globalThis, 'fetch'),
      ...(['writeFile', 'writeFileSync', 'appendFile', 'appendFileSync'] as const).map((name) =>
        vi.spyOn(fs, name),
      ),
      vi.spyOn(fs, 'createWriteStream'),
      vi.spyOn(fs.promises, 'writeFile'),
      vi.spyOn(process, 'emitWarning'),
      vi.spyOn(process.stdout, 'write'),
      vi.spyOn(process.stderr, 'write'),
      ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((name) =>
        vi.spyOn(console, name),
      ),
    ];
    const { valid } = check(request);
    const used = calls.filter((call) => call.mock.calls.length > 0);
    vi.restoreAllMocks();

    expect(valid).toBe(false);
    expect(used).toEqual([]);
  });
});
