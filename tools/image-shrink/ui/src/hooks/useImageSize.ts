/*
 * The size comes a moment after the image. Until then the last blob and its size stay together, so
 * the text next to the image changes once and does not flash.
 */
import { useState } from 'react';

type ImageSize = { width: number; height: number };
export type MeasuredImage = { blob: Blob; size?: ImageSize };

export function useImageSize(blob: Blob | undefined) {
  const [measured, setMeasured] = useState<MeasuredImage>();

  return {
    measured: measured ?? (blob && { blob }),
    onSize: (size: ImageSize) => blob && setMeasured({ blob, size }),
  };
}
