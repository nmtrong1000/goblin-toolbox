export type SlicerErrorCode = 'INVALID_SPEC' | 'OPERATION_NOT_FOUND' | 'OUTPUT_TOO_LARGE';

export class SlicerError extends Error {
  readonly code: SlicerErrorCode;

  constructor(code: SlicerErrorCode, message: string) {
    super(message);
    this.name = 'SlicerError';
    this.code = code;
  }
}
