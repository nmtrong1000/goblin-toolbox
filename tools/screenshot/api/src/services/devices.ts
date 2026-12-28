import {
  defaultDevice,
  type Device,
  type ScreenshotRequest,
} from '@goblin/tool-screenshot-shared/request';
import { KnownDevices } from 'puppeteer-core';
import type { Screen } from '#/integrations/pageCapture.ts';

const presets: Array<[string, Screen]> = [
  [defaultDevice, { viewport: { width: 1280, height: 800, deviceScaleFactor: 1 } }],
  [
    'tablet',
    {
      viewport: { width: 768, height: 1024, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
  ],
  [
    'mobile',
    {
      viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
      userAgent: KnownDevices['iPhone 17'].userAgent,
    },
  ],
];

const screens = new Map<string, Screen>([...presets, ...Object.entries(KnownDevices)]);

export const devices: Device[] = [...screens].map(([name, { viewport }]) => ({
  name,
  width: viewport.width,
  height: viewport.height,
  scale: viewport.deviceScaleFactor ?? 1,
}));

export function findScreen({ device, width, height, scale }: ScreenshotRequest) {
  if (width !== undefined && height !== undefined) {
    return { viewport: { width, height, deviceScaleFactor: scale ?? 1 } };
  }
  return screens.get(device ?? defaultDevice);
}
