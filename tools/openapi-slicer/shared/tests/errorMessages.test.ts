import { describe, expect, it } from 'vitest';
import { errorMessage, errorValues, type ErrorDetail } from '#/errorMessages.ts';

describe('errorMessage', () => {
  it.each<[ErrorDetail, string]>([
    [{ kind: 'SYNTAX_LINE', line: 5 }, 'Syntax error on line 5. Check your JSON or YAML syntax.'],
    [{ kind: 'FIELD', field: 'info' }, 'Invalid or missing info. It must be an object.'],
    [{ kind: 'TOO_DEEP', limit: 200 }, 'Maximum nesting depth exceeded. Limit: 200 levels.'],
    [{ kind: 'TOO_LONG', limit: 4e6 }, 'Document too large. Maximum length: 4,000,000 characters.'],
    [{ kind: 'SLICE_TOO_LARGE' }, 'Slice too large. Select fewer operations.'],
  ])('writes %j', (detail, message) => {
    expect(errorMessage(detail)).toBe(message);
  });
});

describe('errorValues', () => {
  it('writes numbers for the language', () => {
    expect(errorValues({ kind: 'TOO_LONG', limit: 10_000 }, 'vi').limit).toBe('10.000');
  });
});
