/*
 * An error of a parser or of the library can contain text of the document. Only ValidatorError,
 * with a fixed text or with places in the schema, may leave this file.
 */
import { ValidatorError } from '#/errors.ts';
import { findErrors, singleError, unreadable, type CheckError, type Findings } from '#/findings.ts';
import { child, isObject } from '#/json.ts';
import { parseJson, parseYaml, type Parsed } from '#/parse.ts';
import { brokenReferences } from '#/references.ts';
import { englishRules, type RuleTemplates } from '#/rules.ts';
import { limits, type CheckRequest } from '#/schema.ts';
import {
  openapi30Source,
  openapi31AnyDialectSource,
  openapi31Source,
  type Source,
} from '#/source.ts';
import { readSchema } from '#/userSchema.ts';

export type { CheckError } from '#/findings.ts';
export type CheckResult = { valid: boolean; errorCount: number; errors: CheckError[] };

const openapiDialects: unknown[] = [
  undefined,
  'https://spec.openapis.org/oas/3.1/dialect/base',
  'https://spec.openapis.org/oas/3.1/dialect/2024-11-10',
];

export function check(request: CheckRequest, templates: RuleTemplates = englishRules): CheckResult {
  try {
    const findings =
      request.kind === 'openapi'
        ? checkOpenapi(request.document, templates)
        : checkJson(request.document, readSchema(request.schema), templates);
    return { valid: findings.errorCount === 0, ...findings };
  } catch (error) {
    if (error instanceof ValidatorError) throw error;
    throw new ValidatorError(
      'CHECK_FAILED',
      'The check could not finish. The content may be nested too deeply, have too many errors, or have a part that this tool cannot read.',
    );
  }
}

function checkJson(document: string, source: Source, templates: RuleTemplates): Findings {
  const parsed = parseJson(document);
  return 'line' in parsed
    ? unreadable(parsed.line, templates)
    : findErrors(parsed.value, source, templates);
}

function checkOpenapi(text: string, templates: RuleTemplates): Findings {
  const parsed: Parsed = text.trimStart().startsWith('{') ? parseJson(text) : parseYaml(text);
  if ('line' in parsed) return unreadable(parsed.line, templates);
  const document = parsed.value;
  if (!isObject(document)) return singleError('', 'type', 'object', templates);
  const version = child(document, 'openapi');
  if (version === undefined) return singleError('', 'required', 'openapi', templates);
  const minor = typeof version === 'string' && /^3\.([01])\.\d+(?:-.+)?$/.exec(version)?.[1];
  if (!minor) return singleError('/openapi', 'enum', '"3.0.x", "3.1.x"', templates);

  const { errorCount, errors } = findErrors(document, openapiSource(document, minor), templates);
  const broken = brokenReferences(document);
  return {
    errorCount: errorCount + broken.length,
    errors: [
      ...errors,
      ...broken
        .slice(0, limits.errors - errors.length)
        .flatMap((path) => singleError(path, '$ref', '', templates).errors),
    ],
  };
}

function openapiSource(document: Record<string, unknown>, minor: string): Source {
  if (minor === '0') return openapi30Source;
  return openapiDialects.includes(child(document, 'jsonSchemaDialect'))
    ? openapi31Source
    : openapi31AnyDialectSource;
}
