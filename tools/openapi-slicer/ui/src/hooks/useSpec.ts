/*
 * The text is parsed from a deferred value so typing in a large document stays usable.
 * Line ends are made "\n" like the editor does, so its text and this value stay equal.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { readSpec } from '#/lib/readSpec.ts';
import { sampleSpec } from '#/sampleData/samples.ts';

export function useSpec() {
  const [text, setText] = useState(sampleSpec);
  const deferred = useDeferredValue(text);
  const spec = useMemo(() => readSpec(deferred), [deferred]);

  return { text, spec, setText: (next: string) => setText(next.replace(/\r\n?/g, '\n')) };
}
