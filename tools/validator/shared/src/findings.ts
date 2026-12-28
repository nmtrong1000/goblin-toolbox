/*
 * Turns the flat output of the library into one error for each mistake.
 * - The library's texts contain values of the document. Only the name of a missing property is
 *   read from them, and that name comes from the schema.
 * - A "false" row has the place in the document as its keywordLocation. It belongs to the row
 *   before it, or to the list (allOf, anyOf, oneOf) it follows.
 * - The rows of items that do not match "contains" come before the "minContains" row. A "false"
 *   row among them without an owner is seen as one of them.
 * - The same mistake can be found through several keywords. It is counted once.
 * - After an error, the library also reports the parts around it as unevaluated, and the parts
 *   next to it when the error is behind a keyword such as allOf or $ref.
 * - schemaAt() must walk $dynamicRef in the same way as the library.
 */
import { validate, type OutputUnit } from '@cfworker/json-schema';
import { child, isObject, pointerKeys } from '#/json.ts';
import { englishRules, isRule, ruleMessage, type Rule, type RuleTemplates } from '#/rules.ts';
import { limits } from '#/schema.ts';
import type { Source } from '#/source.ts';

export type CheckError = { path: string; rule: Rule; message: string; line?: number };
export type Findings = { errorCount: number; errors: CheckError[] };

type Finding = { rule: Rule; location: string; row: OutputUnit; inner: OutputUnit[] };

const wrappers = new Set([
  '$dynamicRef',
  '$recursiveRef',
  '$ref',
  'additionalItems',
  'additionalProperties',
  'allOf',
  'dependentSchemas',
  'if',
  'items',
  'patternProperties',
  'prefixItems',
  'properties',
  'unevaluatedItems',
  'unevaluatedProperties',
]);
const groups = new Set(['anyOf', 'oneOf', 'propertyNames']);
const samePlace = new Set([
  '$dynamicRef',
  '$ref',
  'allOf',
  'anyOf',
  'dependentSchemas',
  'if',
  'oneOf',
]);
const missingName =
  /^Instance (?:does not have required property|has "[^]*" but does not have) "([^]*)"\.$/;
const maxPathLength = 2_000;
const maxValueLength = 200;
const maxOptions = 5;
const maxOptionsLength = 600;

export function findErrors(
  instance: unknown,
  source: Source,
  templates: RuleTemplates,
  maxErrors: number = limits.errors,
): Findings {
  const { valid, errors } = validate(instance, source.root, source.draft, source.lookup, false);
  const findings = withoutRepeats(collect(errors), source);
  if (!valid && findings.length === 0) throw new Error('The library gave no reason.');
  return {
    errorCount: findings.length,
    errors: findings.slice(0, maxErrors).map((finding) => {
      const error = toError(finding, source, templates);
      return { ...error, path: shorten(error.path, maxPathLength) };
    }),
  };
}

export function singleError(
  path: string,
  rule: Rule,
  expected: string,
  templates: RuleTemplates,
): Findings {
  const message = ruleMessage(templates, rule, expected);
  return { errorCount: 1, errors: [{ path: shorten(path, maxPathLength), rule, message }] };
}

export function unreadable(line: number, templates: RuleTemplates): Findings {
  const message = ruleMessage(templates, 'parse', String(line));
  return { errorCount: 1, errors: [{ path: '', rule: 'parse', message, line }] };
}

function withoutRepeats(findings: Finding[], source: Source): Finding[] {
  const seen = new Map<string, Finding>();
  return findings.filter((finding) => {
    const key = `${finding.location} ${finding.rule} ${finding.row.error}`;
    const first = seen.get(key);
    if (!first) {
      seen.set(key, finding);
      return true;
    }
    const { message } = toError(finding, source, englishRules);
    const messageKey = `${key} ${message}`;
    if (seen.has(messageKey) || toError(first, source, englishRules).message === message) {
      return false;
    }
    seen.set(messageKey, finding);
    return true;
  });
}

function collect(rows: OutputUnit[]): Finding[] {
  const findings: Finding[] = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (isWrapper(row)) continue;
    if (row.keyword === 'minContains') dropContainsRows(findings, row);
    const owner = ownerOf(row, rows[index - 1]);
    const rule = owner && !isSamePlace(owner, row) ? owner.keyword : row.keyword;
    if (!isRule(rule)) throw new Error('The library gave an unknown rule.');
    const inner: OutputUnit[] = [];
    while (groups.has(rule) && index + 1 < rows.length && isInside(rows[index + 1], row)) {
      index += 1;
      inner.push(rows[index]);
    }
    const { instanceLocation } = rule === 'propertyNames' ? inner[0] : row;
    findings.push({ rule, location: instanceLocation, row: owner ?? row, inner });
  }
  return dropFollowingErrors(findings, rows);
}

function isWrapper({ keyword, error }: OutputUnit): boolean {
  return wrappers.has(keyword) || (keyword === 'dependencies' && !missingName.test(error));
}

function isInside(row: OutputUnit, group: OutputUnit): boolean {
  return row.keyword === 'false' || row.keywordLocation.startsWith(`${group.keywordLocation}/`);
}

function ownerOf(row: OutputUnit, previous: OutputUnit | undefined): OutputUnit | undefined {
  if (row.keyword !== 'false' || !previous || !isWrapper(previous)) return undefined;
  const isPart =
    !samePlace.has(previous.keyword) &&
    parentOf(row.instanceLocation) === previous.instanceLocation;
  return isPart || isSamePlace(previous, row) ? previous : undefined;
}

function isSamePlace(row: OutputUnit, other: OutputUnit): boolean {
  return row.instanceLocation === other.instanceLocation;
}

function dropContainsRows(findings: Finding[], { keywordLocation, instanceLocation }: OutputUnit) {
  const contains = `${parentOf(keywordLocation)}/contains/`;
  const isContainsRow = ({ location, row }: Finding) =>
    location.startsWith(`${instanceLocation}/`) &&
    (row.keyword === 'false' || row.keywordLocation.startsWith(contains));
  let last = findings.at(-1);
  while (last && isContainsRow(last)) {
    findings.pop();
    last = findings.at(-1);
  }
}

function dropFollowingErrors(findings: Finding[], rows: OutputUnit[]): Finding[] {
  const isUnevaluated = ({ rule }: Finding) =>
    rule === 'unevaluatedProperties' || rule === 'unevaluatedItems';
  if (!findings.some(isUnevaluated)) return findings;
  const above = new Set<string>();
  const direct = new Set<string>();
  for (const finding of findings) {
    if (!isUnevaluated(finding)) direct.add(finding.location);
    let parent = parentOf(finding.location);
    while (parent !== '' && !above.has(parent)) {
      above.add(parent);
      parent = parentOf(parent);
    }
  }
  const failedSchemas = new Set(
    rows.filter(({ keyword }) => samePlace.has(keyword)).map(schemaAndPlace),
  );
  return findings.filter((finding) => {
    if (!isUnevaluated(finding)) return true;
    const { location, row } = finding;
    return !(above.has(location) || direct.has(location) || failedSchemas.has(schemaAndPlace(row)));
  });
}

function schemaAndPlace({ keywordLocation, instanceLocation }: OutputUnit): string {
  return `${parentOf(keywordLocation)} ${instanceLocation}`;
}

function parentOf(location: string): string {
  return location.slice(0, Math.max(location.lastIndexOf('/'), 0));
}

function toError(finding: Finding, source: Source, templates: RuleTemplates): CheckError {
  const { location, row, inner } = finding;
  const path = decodeURIComponent(location.slice(1));
  const schema = schemaAt(parentOf(row.keywordLocation), source);
  const value = child(schema, row.keyword);
  let { rule } = finding;
  let expected: string;
  if (rule === 'anyOf' || rule === 'oneOf') {
    expected = optionsText(finding, path, value, source, templates);
  } else if (rule === 'propertyNames') {
    expected = toError(collect(inner)[0], source, templates).message;
  } else {
    expected = shorten(missingName.exec(row.error)?.[1] ?? valueText(rule, value), maxValueLength);
  }
  if (rule === 'minimum' && child(schema, 'exclusiveMinimum') === true) rule = 'exclusiveMinimum';
  return { path, rule, message: ruleMessage(templates, rule, expected) };
}

function optionsText(
  { row, inner }: Finding,
  path: string,
  schemas: unknown,
  source: Source,
  templates: RuleTemplates,
): string {
  const options = new Map<string, OutputUnit[]>();
  let current: OutputUnit[] = [];
  for (const innerRow of inner) {
    if (innerRow.keyword !== 'false') {
      const [index] = innerRow.keywordLocation.slice(row.keywordLocation.length + 1).split('/', 1);
      current = options.get(index) ?? [];
      options.set(index, current);
    }
    current.push(innerRow);
  }
  const failing = Array.isArray(schemas) ? schemas.filter((schema) => schema !== false) : [];
  if (options.size < failing.length) return '';
  const texts = [...options].slice(0, maxOptions).map(([index, rows]) => {
    const error = toError(collect(rows)[0], source, templates);
    const place = error.path.slice(path.length);
    return `(${Number(index) + 1}) ${place && `${place}: `}${error.message}`;
  });
  return shorten(texts.join(' '), maxOptionsLength);
}

function valueText(rule: Rule, value: unknown): string {
  if (value === undefined) return 'the value in the schema';
  if (rule === 'type') return [value].flat().join(', ');
  if (rule === 'enum' && Array.isArray(value)) {
    return value.map((item) => JSON.stringify(item)).join(', ');
  }
  if ((rule === 'pattern' || rule === 'format') && typeof value === 'string') return value;
  return JSON.stringify(value);
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

function schemaAt(keywordLocation: string, { root, lookup }: Source): unknown {
  const resources = new Set<string>();
  let part: unknown = root;
  for (const key of pointerKeys(keywordLocation)) {
    if (!isObject(part)) {
      part = child(part, key);
      continue;
    }
    if (typeof part.__absolute_uri__ === 'string') {
      resources.add(part.__absolute_uri__.split('#', 1)[0]);
    }
    if (key === '$ref' && typeof part.__absolute_ref__ === 'string') {
      part = lookup[part.__absolute_ref__];
    } else if (key === '$dynamicRef' && typeof part.__absolute_dynamic_ref__ === 'string') {
      part = dynamicTarget(part.__absolute_dynamic_ref__, resources, lookup);
    } else {
      part = child(part, key);
    }
  }
  return part;
}

function dynamicTarget(uri: string, resources: Set<string>, lookup: Source['lookup']): unknown {
  const target = lookup[uri];
  const anchor = uri.split('#')[1];
  if (!anchor || child(target, '$dynamicAnchor') !== anchor) return target;
  const outermost = [...resources]
    .map((resource) => lookup[`${resource}#${anchor}`])
    .find((candidate) => child(candidate, '$dynamicAnchor') === anchor);
  return outermost ?? target;
}
