/* Every word must be in the name or the size, so "iphone 15" and "393 x 659" both work. */
import { type Device, presetScreens } from '@goblin/tool-screenshot-shared/request';

export function filterDevices(devices: Device[], query: string): Device[] {
  const words = query.toLowerCase().replaceAll('×', 'x').split(/\s+/);
  return devices.filter(({ name, width, height }) => {
    const text = `${name} ${width} x ${height} ${width}x${height}`.toLowerCase();
    return !Object.hasOwn(presetScreens, name) && words.every((word) => text.includes(word));
  });
}
