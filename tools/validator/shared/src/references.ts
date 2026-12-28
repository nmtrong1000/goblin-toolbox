import { child, escapeKey, isObject, pointerKeys } from '#/json.ts';

const plainData = new Set(['example', 'default', 'enum', 'const', 'value']);
const namedParts = new Set([
  '$defs',
  'callbacks',
  'content',
  'definitions',
  'dependentSchemas',
  'encoding',
  'examples',
  'headers',
  'links',
  'parameters',
  'pathItems',
  'paths',
  'patternProperties',
  'properties',
  'requestBodies',
  'responses',
  'schemas',
  'securitySchemes',
  'variables',
  'webhooks',
]);

export function brokenReferences(document: unknown): string[] {
  const broken: string[] = [];
  visitPart(document, '', document, false);
  return broken;

  function visitPart(part: unknown, path: string, root: unknown, keysAreNames: boolean) {
    if (Array.isArray(part)) {
      part.forEach((item, index) => visitPart(item, `${path}/${index}`, root, false));
      return;
    }
    if (!isObject(part)) return;
    const base = !keysAreNames && typeof part.$id === 'string' ? part : root;
    for (const [key, value] of Object.entries(part)) {
      const place = `${path}/${escapeKey(key)}`;
      if (keysAreNames) {
        visitPart(value, place, base, false);
      } else if (key === '$ref') {
        if (typeof value === 'string' && value.startsWith('#/') && !exists(base, value)) {
          broken.push(place);
        }
      } else if (!plainData.has(key) && !(key === 'examples' && Array.isArray(value))) {
        visitPart(value, place, base, namedParts.has(key));
      }
    }
  }
}

function exists(root: unknown, reference: string): boolean {
  try {
    return pointerKeys(reference.slice(1)).reduce(child, root) !== undefined;
  } catch (error) {
    if (error instanceof URIError) return false;
    throw error;
  }
}
