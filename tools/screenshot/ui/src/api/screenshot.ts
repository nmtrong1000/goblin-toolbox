import type { Device, ScreenshotRequestInput } from '@goblin/tool-screenshot-shared/request';
import { ApiError, postJson, readJson } from '@goblin/ui-kit/api/requestJson';

const baseUrl = '/api/tools/screenshot';

export type Capture = {
  blob: Blob;
  ready: boolean;
  pageHeight?: number;
  nextOffset?: number;
};

export async function requestScreenshot(
  body: ScreenshotRequestInput,
  signal: AbortSignal,
): Promise<Capture> {
  const response = await postJson(baseUrl, body, { signal });
  const blob = await response.blob().catch(() => {
    throw new ApiError('NETWORK_ERROR');
  });
  const numberFrom = (header: string) => Number(response.headers.get(header)) || undefined;
  return {
    blob,
    ready: response.headers.get('x-page-ready') !== 'false',
    pageHeight: numberFrom('x-page-height'),
    nextOffset: numberFrom('x-page-next-offset'),
  };
}

export async function requestDevices(signal: AbortSignal): Promise<Device[]> {
  const response = await fetch(`${baseUrl}/devices`, { signal });
  if (!response.ok) throw new ApiError('INTERNAL_ERROR');
  const body = await readJson<{ devices: Device[] }>(response);
  return body.devices;
}
