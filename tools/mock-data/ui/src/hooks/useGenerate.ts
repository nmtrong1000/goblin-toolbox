/*
 * The generator and Faker load on the first Generate (dynamic import), so they are not part of the
 * tool's first download. The key records which schema and options produced the dataset, so the page
 * can tell when the preview is out of date; the output choice is not part of it. preset shows a
 * prebuilt dataset only while nothing has been generated, so a Generate that finishes first wins.
 */
import { useCallback, useState } from 'react';
import type { Dataset } from '@goblin/tool-mock-data-shared/dataset';
import { MockDataError, type MockDataErrorCode } from '@goblin/tool-mock-data-shared/errors';
import type { MockDataRequest } from '@goblin/tool-mock-data-shared/schema';

export type GenerateStatus = 'idle' | 'busy';

export function generateKey(request: MockDataRequest): string {
  return JSON.stringify([request.schema, request.options]);
}

export function useGenerate() {
  const [status, setStatus] = useState<GenerateStatus>('idle');
  const [result, setResult] = useState<{ dataset: Dataset; key: string }>();

  const run = useCallback(
    async (request: MockDataRequest): Promise<MockDataErrorCode | 'UNKNOWN' | undefined> => {
      setStatus('busy');
      try {
        const { generate } = await import('@goblin/tool-mock-data-shared/generate');
        await new Promise((resolve) => window.setTimeout(resolve, 0));
        const dataset = generate(request);
        setResult({ dataset, key: generateKey(request) });
        return undefined;
      } catch (error) {
        return error instanceof MockDataError ? error.code : 'UNKNOWN';
      } finally {
        setStatus('idle');
      }
    },
    [],
  );

  const preset = useCallback((dataset: Dataset, request: MockDataRequest) => {
    setResult((current) => current ?? { dataset, key: generateKey(request) });
  }, []);

  return { status, dataset: result?.dataset, key: result?.key, run, preset };
}
