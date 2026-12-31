/*
 * File names hold the site and the local time of the capture, so files do not get the same name. The
 * parts of a page can have different heights, so their total is a guess that gets better with every
 * part.
 */
const errorCodes = [
  'INVALID_REQUEST',
  'URL_NOT_ALLOWED',
  'TARGET_NOT_FOUND',
  'PAGE_LOAD_FAILED',
  'PAYLOAD_TOO_LARGE',
  'INTERNAL_ERROR',
  'RATE_LIMITED',
  'NETWORK_ERROR',
];

export function baseName(url: string, takenAt: Date): string {
  const site = new URL(url).hostname.replace(/^www\./, '').replaceAll(/[^a-z\d.-]/g, '');
  const two = (value: number) => String(value).padStart(2, '0');
  const date = [takenAt.getFullYear(), takenAt.getMonth() + 1, takenAt.getDate()].map(two).join('');
  const time = [takenAt.getHours(), takenAt.getMinutes(), takenAt.getSeconds()].map(two).join('');
  return `${site}-${date}-${time}`;
}

export function partName(name: string, format: string, part?: number): string {
  const number = part === undefined ? '' : `-${String(part).padStart(2, '0')}`;
  return `${name}${number}.${format === 'jpeg' ? 'jpg' : format}`;
}

export function estimateParts(done: number, offset: number, pageHeight: number): number {
  return done + Math.max(1, Math.ceil((pageHeight - offset) / (offset / done)));
}

export function sizeOfParts(parts: { blob: Blob; width: number; height: number }[]) {
  return {
    width: Math.max(0, ...parts.map((part) => part.width)),
    height: parts.reduce((sum, part) => sum + part.height, 0),
    bytes: parts.reduce((sum, part) => sum + part.blob.size, 0),
  };
}

export function formatBytes(bytes: number, locale: string): string {
  const [size, unit] =
    bytes < 1000 ? [bytes, 'B'] : bytes < 1e6 ? [bytes / 1000, 'KB'] : [bytes / 1e6, 'MB'];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size)} ${unit}`;
}

export function busyMessage(shot?: { parts: unknown[]; expectedParts: number }) {
  return shot
    ? (['capturingParts', { part: shot.parts.length + 1, total: shot.expectedParts }] as const)
    : (['captureBusy', {}] as const);
}

export function errorKey(code: string): string {
  return `errors.${errorCodes.includes(code) ? code : 'INTERNAL_ERROR'}`;
}
