import { useEffect, useState } from 'react';
import type { Device } from '@goblin/tool-screenshot-shared/request';
import { requestDevices } from '#/api/screenshot.ts';

export type DeviceList = ReturnType<typeof useDevices>;

export function useDevices() {
  const [devices, setDevices] = useState<Device[]>();
  const [failed, setFailed] = useState(false);
  const load = !devices && !failed;

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    requestDevices(controller.signal).then(setDevices, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [load]);

  return { devices, failed, retry: () => setFailed(false) };
}
