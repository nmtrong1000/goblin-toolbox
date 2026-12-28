/*
 * Two guards for two races: the latestPick counter for file checks that finish out of order, and
 * an AbortController for requests, whose late answer or error must never replace a newer one.
 * `mounted` is set again on every mount, because StrictMode runs the cleanup once right after the
 * first mount, and a file dropped at that moment must not be lost.
 */
import { useEffect, useRef, useState } from 'react';
import type { ImageType } from '@goblin/tool-image-shrink-shared/imageType';
import type { ShrinkOptions } from '@goblin/tool-image-shrink-shared/options';
import { ApiError } from '@goblin/ui-kit/api/requestJson';
import { requestShrink } from '#/api/shrink.ts';
import { type RefusalReason, checkFile } from '#/lib/fileCheck.ts';
import { type ShrinkForm, parseForm } from '#/lib/shrinkForm.ts';

export type Source = { file: File; type: ImageType };
export type ShrinkResult = { blob: Blob; options: ShrinkOptions };

type ShrinkEvents = {
  onRefused: (reason: RefusalReason) => void;
  onFailed: (code: string) => void;
};

export function useShrink({ onRefused, onFailed }: ShrinkEvents) {
  const [source, setSource] = useState<Source>();
  const [result, setResult] = useState<ShrinkResult>();
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController>(undefined);
  const latestPick = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);

  function reset() {
    request.current?.abort();
    setResult(undefined);
    setBusy(false);
  }

  async function run({ file, type }: Source, options: ShrinkOptions) {
    reset();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const blob = await requestShrink(file, type, options, controller.signal);
      if (!controller.signal.aborted) setResult({ blob, options });
    } catch (error) {
      if (!controller.signal.aborted) {
        onFailed(error instanceof ApiError ? error.code : 'NETWORK_ERROR');
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function pick(file: File, form: ShrinkForm) {
    latestPick.current += 1;
    const current = latestPick.current;
    const check = await checkFile(file);
    if (!mounted.current || current !== latestPick.current) return;
    if (!check.ok) {
      onRefused(check.reason);
      return;
    }
    const next = { file, type: check.type };
    setSource(next);
    const { options } = parseForm(form, check.type);
    if (options) void run(next, options);
    else reset();
  }

  return { source, result, busy, pick, run };
}
