export const imageTypes = ['jpeg', 'png', 'webp'] as const;
export type ImageType = (typeof imageTypes)[number];

export const signatureBytes = 12;

const signatures: [ImageType, RegExp][] = [
  ['jpeg', /^ffd8ff/],
  ['png', /^89504e470d0a1a0a/],
  ['webp', /^52494646.{8}57454250/],
];

export function imageTypeOf(bytes: Uint8Array): ImageType | undefined {
  const hex = Array.from(bytes.subarray(0, signatureBytes), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return signatures.find(([, signature]) => signature.test(hex))?.[0];
}
