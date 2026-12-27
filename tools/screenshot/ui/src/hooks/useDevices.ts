import { useEffect, useState } from 'react';
import type { Device } from '@goblin/tool-screenshot-shared/request';
import { requestDevices } from '#/api/screenshot.ts';

const presets = ['desktop', 'tablet', 'mobile'];

export type DeviceList = ReturnType<typeof useDevices>;

export function useDevices(needed: boolean) {
  const [devices, setDevices] = useState<Device[]>();
  const [failed, setFailed] = useState(false);
  const load = needed && !devices && !failed;

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    requestDevices(controller.signal).then(
      (all) => setDevices(all.filter((device) => !presets.includes(device.name))),
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [load]);

  return { devices, failed, retry: () => setFailed(false) };
}
