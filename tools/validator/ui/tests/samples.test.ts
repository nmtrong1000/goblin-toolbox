import { describe, expect, it } from 'vitest';
import { check } from '@goblin/tool-validator-shared/check';
import { sampleDocuments, sampleSchema } from '#/sampleData/samples.ts';

const places = (result: ReturnType<typeof check>) =>
  result.errors.map(({ path, rule }) => `${path} ${rule}`).sort();

describe('samples', () => {
  it('show three mistakes in the JSON document', () => {
    const result = check({
      kind: 'json-schema',
      document: sampleDocuments['json-schema'],
      schema: sampleSchema,
    });
    expect(places(result)).toEqual([' required', '/age minimum', '/role enum']);
  });

  it('show two mistakes in the OpenAPI document', () => {
    const result = check({ kind: 'openapi', document: sampleDocuments.openapi });
    expect(places(result)).toEqual([
      '/info required',
      '/paths/~1users~1{id}/get/responses/200/content/application~1json/schema/$ref $ref',
    ]);
  });
});
