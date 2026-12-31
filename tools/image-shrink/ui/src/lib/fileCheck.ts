import {
  type ImageType,
  imageTypeOf,
  signatureBytes,
} from '@goblin/tool-image-shrink-shared/imageType';
import { maxImageBytes } from '@goblin/tool-image-shrink-shared/options';

export const acceptedTypes = 'image/png,image/jpeg,image/webp';

export type RefusalReason = 'tooLarge' | 'notImage' | 'unreadable';
export type FileCheck = { ok: true; type: ImageType } | { ok: false; reason: RefusalReason };

export async function checkFile(file: File): Promise<FileCheck> {
  if (file.size > maxImageBytes) return { ok: false, reason: 'tooLarge' };
  let head: ArrayBuffer;
  try {
    head = await file.slice(0, signatureBytes).arrayBuffer();
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  const type = imageTypeOf(new Uint8Array(head));
  return type ? { ok: true, type } : { ok: false, reason: 'notImage' };
}
