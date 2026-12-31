import { errorMessage, type ErrorDetail } from '#/errorMessages.ts';

export type SlicerErrorCode = 'INVALID_SPEC' | 'OPERATION_NOT_FOUND' | 'OUTPUT_TOO_LARGE';

export class SlicerError extends Error {
  readonly code: SlicerErrorCode;
  readonly detail: ErrorDetail | undefined;

  constructor(code: SlicerErrorCode, reason: ErrorDetail | string) {
    super(typeof reason === 'string' ? reason : errorMessage(reason));
    this.name = 'SlicerError';
    this.code = code;
    this.detail = typeof reason === 'string' ? undefined : reason;
  }
}
