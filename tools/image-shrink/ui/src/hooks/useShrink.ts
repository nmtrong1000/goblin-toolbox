/*
 * The result follows the image and the options: whenever it does not fit them, a request is due. A
 * new image or format is sent at once. A number waits until the user stops typing, leaves the field
 * or presses Enter, because a half typed number (8 on the way to 85) is often valid too. The
 * latestPick counter is for file checks that finish out of order. `mounted` is set again on every
 * mount, because StrictMode runs the cleanup once right after the first mount. An outcome without a
 * blob is a failed request.
 */
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ImageType } from '@goblin/tool-image-shrink-shared/imageType';
import { shrinkOptionsSchema } from '@goblin/tool-image-shrink-shared/options';
import { ApiError } from '@goblin/ui-kit/api/requestJson';
import { requestShrink } from '#/api/shrink.ts';
import { type RefusalReason, checkFile } from '#/lib/fileCheck.ts';
import { type ShrinkForm, parseForm } from '#/lib/shrinkForm.ts';

export type Source = { file: File; type: ImageType };
type Outcome = { source: Source; optionsKey: string; blob?: Blob };

type ShrinkEvents = {
  onRefused: (reason: RefusalReason) => void;
  onFailed: (code: string) => void;
};

const typingPauseMs = 1500;

export function useShrink(form: ShrinkForm, { onRefused, onFailed }: ShrinkEvents) {
  const [source, setSource] = useState<Source>();
  const [outcome, setOutcome] = useState<Outcome>();
  const latestPick = useRef(0);
  const sent = useRef<{ source: Source; format: string }>(undefined);
  const sendWaiting = useRef<() => void>(undefined);
  const [sending, setSending] = useState(false);
  const mounted = useRef(true);
  const { options, invalid, pngResult } = parseForm(form, source?.type);
  const optionsKey = options && JSON.stringify(options);
  const last = source && outcome?.source === source ? outcome : undefined;
  const fitting = last?.optionsKey === optionsKey ? last : undefined;
  const busy = source !== undefined && optionsKey !== undefined && !fitting;
  const reportFailure = useEffectEvent(onFailed);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const controller = new AbortController();
    const sentOptions = shrinkOptionsSchema.parse(JSON.parse(optionsKey));
    const { format } = sentOptions;
    const send = async () => {
      window.clearTimeout(timer);
      sendWaiting.current = undefined;
      sent.current = { source, format };
      setSending(true);
      let blob: Blob | undefined;
      try {
        blob = await requestShrink(source.file, source.type, sentOptions, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        reportFailure(error instanceof ApiError ? error.code : 'NETWORK_ERROR');
      }
      if (!controller.signal.aborted) setOutcome({ source, optionsKey, blob });
    };
    const isTyping = sent.current?.source === source && sent.current.format === format;
    const timer = window.setTimeout(() => void send(), isTyping ? typingPauseMs : 0);
    sendWaiting.current = () => void send();
    return () => {
      window.clearTimeout(timer);
      sendWaiting.current = undefined;
      controller.abort();
      setSending(false);
    };
  }, [busy, source, optionsKey]);

  async function pick(file: File) {
    latestPick.current += 1;
    const current = latestPick.current;
    const check = await checkFile(file);
    if (!mounted.current || current !== latestPick.current) return;
    if (check.ok) setSource({ file, type: check.type });
    else onRefused(check.reason);
  }

  function clear() {
    latestPick.current += 1;
    setSource(undefined);
    setOutcome(undefined);
  }

  return {
    source,
    result: last?.blob,
    fresh: fitting?.blob !== undefined,
    failed: fitting !== undefined && fitting.blob === undefined,
    busy,
    sending,
    invalid,
    pngResult,
    pick,
    clear,
    sendNow: () => sendWaiting.current?.(),
    retry: () => {
      sent.current = undefined;
      setOutcome(undefined);
    },
  };
}
