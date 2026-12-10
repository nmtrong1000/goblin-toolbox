export type MockDataErrorCode =
  'INVALID_REQUEST' | 'INVALID_SCHEMA' | 'TOO_MANY_CELLS' | 'UNIQUE_EXHAUSTED' | 'OUTPUT_TOO_LARGE';

export class MockDataError extends Error {
  readonly code: MockDataErrorCode;

  constructor(code: MockDataErrorCode, message: string) {
    super(message);
    this.name = 'MockDataError';
    this.code = code;
  }
}
