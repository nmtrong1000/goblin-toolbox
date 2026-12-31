/*
 * A long page comes in parts: every answer says where the next one starts. The parts that have
 * arrived stay when the user stops or a later part fails. When the next part is not found, the page
 * became shorter since the last part, so that part was the end. `CaptureView` is what the page needs
 * to show the image: the screen it was taken on, and if it starts at the top left corner of the
 * page.
 */
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@goblin/ui-kit/api/requestJson';
import type { ScreenshotRequestInput } from '@goblin/tool-screenshot-shared/request';
import { type Capture, requestScreenshot } from '#/api/screenshot.ts';
import { measureImage } from '#/lib/measureImage.ts';
import { baseName, estimateParts } from '#/lib/result.ts';
import type { Screen } from '#/lib/screen.ts';

export type CaptureView = { screen: Screen; fromPageStart: boolean };
export type ShotPart = { blob: Blob; src: string; width: number; height: number };
export type Shot = CaptureView & {
  parts: ShotPart[];
  name: string;
  format: string;
  ready: boolean;
  percent: number;
  expectedParts: number;
};

const maxParts = 30;
const worthRetrying = ['PAGE_LOAD_FAILED', 'INTERNAL_ERROR', 'NETWORK_ERROR'];
const codeOf = (failure: unknown) =>
  failure instanceof ApiError ? failure.code : 'INTERNAL_ERROR';

async function requestNextPart(
  body: ScreenshotRequestInput,
  signal: AbortSignal,
): Promise<Capture | undefined> {
  const request = () => requestScreenshot(body, signal);
  try {
    return await request().catch((failure: unknown) => {
      if (signal.aborted || !worthRetrying.includes(codeOf(failure))) throw failure;
      return request();
    });
  } catch (failure) {
    if (codeOf(failure) === 'TARGET_NOT_FOUND') return undefined;
    throw failure;
  }
}

export function useCapture() {
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState<Shot>();
  const [error, setError] = useState<string>();
  const current = useRef<AbortController>(undefined);
  const sources = useRef<string[]>([]);

  function release() {
    current.current?.abort();
    for (const src of sources.current) URL.revokeObjectURL(src);
    sources.current = [];
  }

  useEffect(() => release, []);

  async function capture(body: ScreenshotRequestInput, view: CaptureView) {
    release();
    const controller = new AbortController();
    const { signal } = controller;
    current.current = controller;
    setBusy(true);
    setShot(undefined);
    setError(undefined);

    const format = body.format ?? 'png';
    let taken: Shot = {
      ...view,
      parts: [],
      name: baseName(body.url, new Date()),
      format,
      ready: true,
      percent: 0,
      expectedParts: 1,
    };
    let offset: number | undefined = 0;
    try {
      while (offset !== undefined && taken.parts.length < maxParts) {
        const result: Capture | undefined =
          offset === 0
            ? await requestScreenshot(body, signal)
            : await requestNextPart({ ...body, offset }, signal);
        if (signal.aborted) return;
        offset = result?.nextOffset;
        const percent =
          offset === undefined ? 100 : Math.floor((offset / (result?.pageHeight ?? offset)) * 100);
        if (result) {
          const src = URL.createObjectURL(result.blob);
          sources.current.push(src);
          const part = { blob: result.blob, src, ...(await measureImage(src)) };
          if (signal.aborted) return;
          taken = {
            ...taken,
            parts: [...taken.parts, part],
            ready: taken.ready && result.ready,
          };
        }
        const done = taken.parts.length;
        const expectedParts =
          offset === undefined
            ? done
            : Math.min(maxParts, estimateParts(done, offset, result?.pageHeight ?? offset));
        taken = { ...taken, percent, expectedParts };
        setShot(taken);
      }
    } catch (failure) {
      if (signal.aborted) return;
      setError(codeOf(failure));
    }
    setBusy(false);
  }

  function stop() {
    current.current?.abort();
    setBusy(false);
  }

  return { busy, shot, error, capture, stop };
}
