/*
 * Only the newest file counts: each new one aborts the request before it, so a slow earlier answer
 * can never replace the later result or raise its error.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@goblin/ui-kit/api/requestJson';
import { convertDocument } from '#/api/convertDocument.ts';

export type Conversion =
  | { status: 'empty' }
  | { status: 'converting'; fileName: string }
  | { status: 'ready'; fileName: string; markdown: string };

export function useConversion() {
  const [conversion, setConversion] = useState<Conversion>({ status: 'empty' });
  const running = useRef<AbortController>(null);

  useEffect(() => () => running.current?.abort(), []);

  const convert = useCallback(async (file: File): Promise<string | undefined> => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const fileName = file.name;
    setConversion({ status: 'converting', fileName });
    try {
      const markdown = await convertDocument(file, controller.signal);
      if (!controller.signal.aborted) setConversion({ status: 'ready', fileName, markdown });
    } catch (error) {
      if (controller.signal.aborted) return undefined;
      setConversion({ status: 'empty' });
      return error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
    }
    return undefined;
  }, []);

  const clear = useCallback(() => setConversion({ status: 'empty' }), []);

  return { conversion, convert, clear };
}
