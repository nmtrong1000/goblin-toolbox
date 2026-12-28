export type ValidatorErrorCode = 'INVALID_SCHEMA' | 'CHECK_FAILED' | 'BUSY';

export class ValidatorError extends Error {
  readonly code: ValidatorErrorCode;

  constructor(code: ValidatorErrorCode, message: string) {
    super(message);
    this.name = 'ValidatorError';
    this.code = code;
  }
}
