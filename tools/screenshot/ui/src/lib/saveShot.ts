/*
 * One image is saved as it is. Several go into a ZIP without compression: they are compressed
 * already.
 */
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import type { Shot } from '#/hooks/useCapture.ts';
import { partName } from '#/lib/result.ts';

export async function saveShot({ parts, name, format }: Shot) {
  const [first] = parts;
  if (!first) return;
  if (parts.length === 1) {
    saveFile(first.blob, partName(name, format));
    return;
  }
  const { zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  for (const [index, { blob }] of parts.entries()) {
    files[partName(name, format, index + 1)] = new Uint8Array(await blob.arrayBuffer());
  }
  const zip = zipSync(files, { level: 0 });
  saveFile(new Blob([zip], { type: 'application/zip' }), `${name}.zip`);
}
