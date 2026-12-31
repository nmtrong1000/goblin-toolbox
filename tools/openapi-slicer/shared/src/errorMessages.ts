/*
 * The one place for the English text of every error about a document: the API sends it as the error
 * message, and the UI uses the same keys in its English locale. Text from the document never goes
 * into it. `errorValues` gives the values for the {{placeholders}}, with numbers written for the
 * language.
 */
export type ErrorDetail =
  | { kind: 'SYNTAX_LINE'; line: number }
  | { kind: 'FIELD'; field: 'info' | 'paths' }
  | { kind: 'TOO_DEEP' | 'TOO_MANY_OPERATIONS' | 'TOO_LONG'; limit: number }
  | {
      kind: 'SYNTAX' | 'NOT_OPENAPI' | 'SWAGGER' | 'VERSION' | 'REFERENCES' | 'SLICE_TOO_LARGE';
    };

export const errorTexts = {
  'errorTitle.SYNTAX_LINE': 'Syntax error on line {{line}}.',
  'errorHint.SYNTAX_LINE': 'Check your JSON or YAML syntax.',
  'errorTitle.SYNTAX': 'Syntax error.',
  'errorHint.SYNTAX': 'Check your JSON or YAML syntax.',
  'errorTitle.NOT_OPENAPI': 'Invalid OpenAPI document.',
  'errorHint.NOT_OPENAPI': 'Required fields: openapi, info, and paths.',
  'errorTitle.SWAGGER': 'Swagger 2.0 is not supported.',
  'errorHint.SWAGGER': 'Convert it to OpenAPI 3.0 or 3.1.',
  'errorTitle.VERSION': 'Invalid or missing OpenAPI version.',
  'errorHint.VERSION': 'Example: 3.0.3 or 3.1.0.',
  'errorTitle.FIELD': 'Invalid or missing {{field}}.',
  'errorHint.FIELD': 'It must be an object.',
  'errorTitle.TOO_DEEP': 'Maximum nesting depth exceeded.',
  'errorHint.TOO_DEEP': 'Limit: {{limit}} levels.',
  'errorTitle.TOO_MANY_OPERATIONS': 'Operation limit exceeded.',
  'errorHint.TOO_MANY_OPERATIONS': 'Maximum: {{limit}}.',
  'errorTitle.REFERENCES': 'Invalid $ref chain.',
  'errorHint.REFERENCES': 'Circular or excessively long references detected.',
  'errorTitle.TOO_LONG': 'Document too large.',
  'errorHint.TOO_LONG': 'Maximum length: {{limit}} characters.',
  'errorTitle.SLICE_TOO_LARGE': 'Slice too large.',
  'errorHint.SLICE_TOO_LARGE': 'Select fewer operations.',
} as const;

export function errorValues(detail: ErrorDetail, language: string): Record<string, string> {
  const numbers = new Intl.NumberFormat(language);
  return Object.fromEntries(
    Object.entries(detail).map(([name, value]) => [
      name,
      typeof value === 'number' ? numbers.format(value) : value,
    ]),
  );
}

export function errorMessage(detail: ErrorDetail): string {
  const values = errorValues(detail, 'en');
  const text = `${errorTexts[`errorTitle.${detail.kind}`]} ${errorTexts[`errorHint.${detail.kind}`]}`;
  return text.replace(/{{(\w+)}}/g, (_match, name: string) => values[name]);
}
