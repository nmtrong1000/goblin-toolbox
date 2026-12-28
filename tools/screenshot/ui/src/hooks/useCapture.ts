import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@goblin/ui-kit/api/requestJson';
import type { ScreenshotRequestInput } from '@goblin/tool-screenshot-shared/request';
import { requestScreenshot } from '#/api/screenshot.ts';

export type Shot = { blob: Blob; src: string; format: string; ready: boolean };

export function useCapture() {
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState<Shot>();
  const [error, setError] = useState<string>();
  const current = useRef<AbortController>(undefined);
  const src = shot?.src;

  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    if (src) return () => URL.revokeObjectURL(src);
  }, [src]);

  async function capture(body: ScreenshotRequestInput) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      const { blob, ready } = await requestScreenshot(body, controller.signal);
      if (controller.signal.aborted) return;
      setShot({ blob, ready, src: URL.createObjectURL(blob), format: body.format ?? 'png' });
    } catch (failure) {
      if (controller.signal.aborted) return;
      setShot(undefined);
      setError(failure instanceof ApiError ? failure.code : 'INTERNAL_ERROR');
    }
    setBusy(false);
  }

  return { busy, shot, error, capture };
}
