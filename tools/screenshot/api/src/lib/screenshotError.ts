export type ScreenshotErrorCode =
  | 'INVALID_REQUEST'
  | 'URL_NOT_ALLOWED'
  | 'OUTPUT_TOO_LARGE'
  | 'TARGET_NOT_FOUND'
  | 'PAGE_LOAD_FAILED';

const messages = {
  URL_NOT_ALLOWED:
    'The URL points to a private or local address. Only public pages can be captured.',
  OUTPUT_TOO_LARGE:
    'The image is too large. Use JPEG, a lower scale, a smaller area or fullPage: false.',
  TARGET_NOT_FOUND: 'The page has nothing to capture for this selector or clip.',
  PAGE_LOAD_FAILED: 'The page could not be loaded.',
};

export class ScreenshotError extends Error {
  constructor(code: keyof typeof messages);
  constructor(code: ScreenshotErrorCode, message: string);
  constructor(
    readonly code: ScreenshotErrorCode,
    message = messages[code as keyof typeof messages],
  ) {
    super(message);
  }
}
