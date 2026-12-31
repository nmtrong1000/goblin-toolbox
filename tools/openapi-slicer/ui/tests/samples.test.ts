import { describe, expect, it } from 'vitest';
import { sliceDocument } from '@goblin/tool-openapi-slicer-shared/slice';
import { readSpec } from '#/lib/readSpec.ts';
import { sampleSpec } from '#/sampleData/samples.ts';

describe('samples', () => {
  it('shows that a slice keeps nested components and drops the others', () => {
    const spec = readSpec(sampleSpec);
    if (spec.status !== 'ready') throw new Error('The sample is not a valid document');
    expect(spec.operations).toHaveLength(5);

    const slice = sliceDocument(spec.document, [{ method: 'get', path: '/orders/{id}' }]);
    expect(slice.components).toEqual({
      schemas: { Order: expect.anything(), Product: expect.anything() },
    });
  });
});
