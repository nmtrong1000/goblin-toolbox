/*
 * On open, if the schema is still the untouched sample, shows the prebuilt sample dataset for its
 * locale instead of generating: the file is a small separate chunk and Faker is not loaded. Any edit
 * to the schema or options before that means no sample is shown. Runs once per page open.
 */
import { useEffect, useRef } from 'react';
import type { Dataset } from '@goblin/tool-mock-data-shared/dataset';
import { sampleRequest } from '@goblin/tool-mock-data-shared/sample';
import type { MockDataRequest } from '@goblin/tool-mock-data-shared/schema';
import { generateKey } from '#/hooks/useGenerate.ts';

async function loadSample(locale: MockDataRequest['options']['locale']): Promise<Dataset> {
  const module =
    locale === 'vi'
      ? await import('@goblin/tool-mock-data-shared/sampleData/vi')
      : await import('@goblin/tool-mock-data-shared/sampleData/en');
  return module.sampleDataset;
}

export function useSampleDataset(
  request: MockDataRequest,
  preset: (dataset: Dataset, request: MockDataRequest) => void,
) {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const { locale } = request.options;
    if (generateKey(request) !== generateKey(sampleRequest(locale))) return;
    void loadSample(locale).then((dataset) => preset(dataset, request));
  }, [request, preset]);
}
