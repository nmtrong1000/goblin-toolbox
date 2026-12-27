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

export function fileName(format: string): string {
  return `screenshot.${format === 'jpeg' ? 'jpg' : format}`;
}

export function formatBytes(bytes: number, locale: string): string {
  const [size, unit] =
    bytes < 1000 ? [bytes, 'B'] : bytes < 1e6 ? [bytes / 1000, 'KB'] : [bytes / 1e6, 'MB'];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size)} ${unit}`;
}

export function errorKey(code: string): string {
  return `errors.${errorCodes.includes(code) ? code : 'INTERNAL_ERROR'}`;
}
