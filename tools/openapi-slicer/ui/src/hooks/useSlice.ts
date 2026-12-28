import { useMemo, useState } from 'react';
import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import type { SpecFormat } from '@goblin/tool-openapi-slicer-shared/schema';
import { buildSlice, type Slice } from '#/lib/buildSlice.ts';
import { operationKey } from '#/lib/operationList.ts';
import type { Spec } from '#/lib/readSpec.ts';

export function useSlice(spec: Spec) {
  const [keys, setKeys] = useState<ReadonlySet<string>>(new Set());
  const [choice, setChoice] = useState<SpecFormat>();
  const selected = useMemo(
    () =>
      spec.status === 'ready'
        ? spec.operations.filter((operation) => keys.has(operationKey(operation)))
        : [],
    [spec, keys],
  );
  const format = choice ?? (spec.status === 'ready' ? spec.format : 'json');
  const slice = useMemo<Slice>(
    () =>
      spec.status === 'ready' ? buildSlice(spec.document, selected, format) : { status: 'empty' },
    [spec, selected, format],
  );

  function toggle(operation: Operation) {
    const next = new Set(selected.map(operationKey));
    const key = operationKey(operation);
    if (!next.delete(key)) next.add(key);
    setKeys(next);
  }

  function reset() {
    setKeys(new Set());
    setChoice(undefined);
  }

  return {
    selected,
    slice,
    format,
    toggle,
    setFormat: setChoice,
    clearSelection: () => setKeys(new Set()),
    reset,
  };
}
