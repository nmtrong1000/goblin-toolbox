import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatDocument, parseSpec } from '#/document.ts';
import { listOperations } from '#/operations.ts';
import { sliceDocument } from '#/slice.ts';
import { getOwn } from '#/values.ts';

const { document } = parseSpec(
  readFileSync(new URL('../../docs/openapi.yaml', import.meta.url), 'utf8'),
);

describe('the API contract of this tool', () => {
  it('can be listed', () => {
    expect(listOperations(document)).toEqual([
      expect.objectContaining({
        method: 'post',
        path: '/api/tools/openapi-slicer/list',
        operationId: 'listOperations',
      }),
      expect.objectContaining({
        method: 'post',
        path: '/api/tools/openapi-slicer/slice',
        operationId: 'sliceDocument',
      }),
      expect.objectContaining({
        method: 'get',
        path: '/api/tools/openapi-slicer/health',
        operationId: 'health',
      }),
    ]);
  });

  it('can be sliced to a document that the validator accepts', { timeout: 60_000 }, () => {
    const slice = sliceDocument(document, [{ operationId: 'sliceDocument' }]);
    const folder = mkdtempSync(path.join(tmpdir(), 'openapi-slicer-'));
    try {
      const file = path.join(folder, 'slice.yaml');
      writeFileSync(file, formatDocument(slice, 'yaml'));
      const { status, stdout, stderr } = spawnSync(
        fileURLToPath(new URL('../node_modules/.bin/redocly', import.meta.url)),
        ['lint', file, '--extends=spec'],
        {
          cwd: folder,
          encoding: 'utf8',
          env: { ...process.env, REDOCLY_TELEMETRY: 'off', REDOCLY_SUPPRESS_UPDATE_NOTICE: 'true' },
        },
      );

      expect(status, `${stdout}${stderr}`).toBe(0);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
    expect(Object.keys(Object(slice.paths))).toEqual(['/api/tools/openapi-slicer/slice']);
    expect(Object.keys(Object(getOwn(slice.components, 'schemas')))).toEqual([
      'SliceRequest',
      'Spec',
      'OperationSelector',
      'Error',
    ]);
  });
});
