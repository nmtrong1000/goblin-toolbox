/*
 * The target belongs to one result: after an edit or a new check it is dropped, so a rebuilt
 * editor does not jump to an old place. locateError loads here, to keep its parsers out of the
 * first download.
 */
import { useState } from 'react';
import type { CheckError } from '@goblin/tool-validator-shared/check';
import type { CheckKind, Outcome } from '#/hooks/useCheck.ts';

export function useErrorTarget(text: string, kind: CheckKind, outcome: Outcome | undefined) {
  const [selected, setSelected] = useState<{ offset: number; outcome: Outcome }>();

  async function select(error: CheckError) {
    if (!outcome) return;
    const { locateError } = await import('#/lib/locateError.ts');
    setSelected({ offset: locateError(text, kind, error), outcome });
  }

  return { target: selected && selected.outcome === outcome ? selected : undefined, select };
}
