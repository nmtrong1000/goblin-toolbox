import { expect, it } from 'vitest';
import { filterDevices } from '#/lib/filterDevices.ts';

const device = (name: string, width: number, height: number) => ({ name, width, height, scale: 1 });
const devices = [
  device('desktop', 1280, 800),
  device('iPhone 15', 393, 659),
  device('iPhone 15 landscape', 734, 343),
  device('Pixel 5', 393, 851),
];

it.each([
  ['', ['iPhone 15', 'iPhone 15 landscape', 'Pixel 5']],
  ['  IPHONE land ', ['iPhone 15 landscape']],
  ['393', ['iPhone 15', 'Pixel 5']],
  ['393x659', ['iPhone 15']],
  ['393 × 659', ['iPhone 15']],
  ['nokia', []],
])('finds devices for "%s", without the presets', (query, names) => {
  expect(filterDevices(devices, query).map(({ name }) => name)).toEqual(names);
});
