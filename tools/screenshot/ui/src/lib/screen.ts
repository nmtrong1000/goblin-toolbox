/*
 * A custom size that is still being typed falls back to the desktop size, so the frame always fits.
 */
import { type Device, limits, presetScreens } from '@goblin/tool-screenshot-shared/request';
import type { FormValues } from '#/lib/form.ts';

export type Screen = Omit<Device, 'name'>;

export function screenOf(values: FormValues, devices: Device[] = []): Screen {
  if (values.device === 'custom') {
    const size = (name: 'width' | 'height' | 'scale') => {
      const value = Number(values[name]);
      const { min, max } = limits[name];
      return value >= min && value <= max ? value : presetScreens.desktop[name];
    };
    return { width: size('width'), height: size('height'), scale: size('scale') };
  }
  return (
    devices.find(({ name }) => name === values.device) ??
    Object.entries(presetScreens).find(([name]) => name === values.device)?.[1] ??
    presetScreens.desktop
  );
}

export function frameKind({ width, height }: Screen): 'phone' | 'tablet' | 'desktop' {
  const shortSide = Math.min(width, height);
  if (shortSide <= 500) return 'phone';
  return width / height < 1.5 ? 'tablet' : 'desktop';
}
