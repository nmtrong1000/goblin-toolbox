import type { ImageType } from '@goblin/tool-image-shrink-shared/imageType';
import type { ShrinkOptions } from '@goblin/tool-image-shrink-shared/options';
import { postFile } from '@goblin/ui-kit/api/requestJson';

export async function requestShrink(
  file: File,
  type: ImageType,
  { maxEdge, format, quality }: ShrinkOptions,
  signal: AbortSignal,
): Promise<Blob> {
  const query = new URLSearchParams({
    maxEdge: String(maxEdge),
    format,
    quality: String(quality),
  });
  const url = `/api/tools/image-shrink?${query}`;
  const response = await postFile(url, file, `image/${type}`, { signal });
  return response.blob();
}
