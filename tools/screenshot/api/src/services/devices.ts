import {
  defaultDevice,
  type Device,
  presetScreens,
  type ScreenshotRequest,
} from '@goblin/tool-screenshot-shared/request';
import { KnownDevices } from 'puppeteer-core';
import type { Screen } from '#/integrations/pageCapture.ts';

const viewportOf = ({ width, height, scale }: Omit<Device, 'name'>) => ({
  width,
  height,
  deviceScaleFactor: scale,
});

const presets: Array<[string, Screen]> = [
  [defaultDevice, { viewport: viewportOf(presetScreens.desktop) }],
  [
    'tablet',
    {
      viewport: { ...viewportOf(presetScreens.tablet), isMobile: true, hasTouch: true },
    },
  ],
  [
    'mobile',
    {
      viewport: { ...viewportOf(presetScreens.mobile), isMobile: true, hasTouch: true },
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
