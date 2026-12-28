import { ApiError, postFile } from '@goblin/ui-kit/api/requestJson';
import {
  documentContentTypes,
  maxDocumentBytes,
} from '@goblin/tool-document-to-markdown-shared/document';
import { kindFromName } from '#/lib/documentName.ts';

export async function convertDocument(file: File, signal: AbortSignal): Promise<string> {
  const kind = kindFromName(file.name);
  if (!kind) throw new ApiError('UNSUPPORTED_TYPE');
  if (file.size > maxDocumentBytes) throw new ApiError('PAYLOAD_TOO_LARGE');
  const response = await postFile(
    '/api/tools/document-to-markdown',
    file,
    documentContentTypes[kind],
    { signal },
  );
  try {
    return await response.text();
  } catch {
    throw new ApiError('NETWORK_ERROR');
  }
}
