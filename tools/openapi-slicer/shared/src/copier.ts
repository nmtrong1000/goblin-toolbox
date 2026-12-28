/*
 * Copies parts of a document and collects the components they refer to. Fields beside a replaced
 * `$ref` are put over the copy. A component is copied from a queue, not where it is found, so
 * components that refer to each other end and long chains of them do not fill the call stack.
 * The size check does not see a copy that is only another reference, so copies have their own limit.
 * It is higher than the number of values that fit in the largest output.
 * Own fields are written into the copy, which is always a new object: a new object per level would
 * copy a large target again and again. `defineProperty` also works for a field named `__proto__`.
 */
import { findAnchors, type ComponentName } from '#/anchors.ts';
import type { OpenApiDocument } from '#/document.ts';
import { SlicerError } from '#/errors.ts';
import { createOutputSize } from '#/outputSize.ts';
import { createResolver, decodeFragment, parsePointer } from '#/resolver.ts';
import { entriesOf, getOwn, isObject, memoize, type JsonObject } from '#/values.ts';

type Target =
  | ({ kind: 'component' } & ComponentName)
  | { kind: 'anchor'; name: string }
  | { kind: 'dropped'; value: unknown }
  | { kind: 'other' };

const maxNestedCopies = 50;
const maxCopies = 500_000;

export function createCopier(
  document: OpenApiDocument,
  isInSlice: (pointer: readonly string[]) => boolean,
) {
  const components = getOwn(document, 'components');
  const size = createOutputSize();
  const resolve = createResolver(document);
  const kept = new Map<string, Map<string, unknown>>();
  const queue: (ComponentName & { value: unknown })[] = [];
  const openCopies = new Set<string>();
  let anchors: ReturnType<typeof findAnchors> | undefined;
  let currentComponent: unknown;
  let copies = 0;

  const targetOf = memoize((reference: string): Target => {
    const pointer = parsePointer(reference);
    if (!pointer) {
      const isAnchor = reference.startsWith('#') && reference.length > 1;
      return isAnchor ? { kind: 'anchor', name: decodeFragment(reference) } : { kind: 'other' };
    }
    const [root, section, name] = pointer;
    if (root === 'components') {
      return name === undefined ? { kind: 'other' } : { kind: 'component', section, name };
    }
    const value = isInSlice(pointer) ? undefined : resolve(reference);
    return value === undefined ? { kind: 'other' } : { kind: 'dropped', value };
  });

  function keepComponent({ section, name }: ComponentName): boolean {
    const entries = getOwn(components, section);
    if (!isObject(entries) || !Object.hasOwn(entries, name)) return false;
    const names = kept.get(section) ?? new Map<string, unknown>();
    kept.set(section, names);
    if (!names.has(name)) {
      names.set(name, undefined);
      queue.push({ section, name, value: entries[name] });
    }
    return true;
  }

  function followReference(reference: unknown) {
    if (typeof reference !== 'string') return;
    const target = targetOf(reference);
    switch (target.kind) {
      case 'component':
        keepComponent(target);
        return;
      case 'anchor': {
        anchors ??= findAnchors(document);
        const owners = anchors.get(target.name);
        if (!owners || owners.has(currentComponent)) return;
        const [first] = owners.values();
        keepComponent(first);
        return;
      }
      case 'dropped':
      case 'other':
        return;
    }
  }

  function followNames(value: JsonObject) {
    followReference(getOwn(value, '$ref'));
    followReference(getOwn(value, '$dynamicRef'));
    for (const [, name] of entriesOf(getOwn(getOwn(value, 'discriminator'), 'mapping'))) {
      if (typeof name !== 'string') continue;
      if (!keepComponent({ section: 'schemas', name })) followReference(name);
    }
    const security = getOwn(value, 'security');
    if (!Array.isArray(security)) return;
    for (const [name] of [...new Set<unknown>(security)].flatMap(entriesOf)) {
      keepComponent({ section: 'securitySchemes', name });
    }
  }

  function copy(value: unknown, depth: number, key?: string): unknown {
    const reference = getOwn(value, '$ref');
    if (isObject(value) && typeof reference === 'string') {
      const target = targetOf(reference);
      if (target.kind === 'dropped') {
        return copyTarget(value, reference, target.value, depth, key);
      }
    }
    size.addNode(depth, key, value);
    if (Array.isArray(value)) return value.map((item) => copy(item, depth + 1));
    return isObject(value) ? copyFields(value, depth) : value;
  }

  function copyTarget(
    value: JsonObject,
    reference: string,
    target: unknown,
    depth: number,
    key?: string,
  ): unknown {
    if (openCopies.has(reference) || openCopies.size === maxNestedCopies) {
      throw new SlicerError(
        'INVALID_SPEC',
        `References outside components form a loop, or are more than ${maxNestedCopies} levels deep.`,
      );
    }
    copies += 1;
    if (copies > maxCopies) {
      throw new SlicerError('OUTPUT_TOO_LARGE', `The output needs more than ${maxCopies} copies.`);
    }
    openCopies.add(reference);
    const copied = copy(target, depth, key);
    openCopies.delete(reference);
    if (!isObject(copied)) return copied;
    const ownFields = Object.entries(value).filter(([name]) => name !== '$ref');
    for (const [name, field] of Object.entries(copyFields(Object.fromEntries(ownFields), depth))) {
      const property = { value: field, writable: true, enumerable: true, configurable: true };
      Object.defineProperty(copied, name, property);
    }
    return copied;
  }

  function copyFields(value: JsonObject, depth: number): JsonObject {
    followNames(value);
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [name, copy(item, depth + 1, name)]),
    );
  }

  function copyKeptComponents(): JsonObject {
    for (const { section, name, value } of queue) {
      currentComponent = value;
      kept.get(section)?.set(name, copy(value, 3, name));
    }
    return Object.fromEntries(
      entriesOf(components).flatMap(([section, entries]) => {
        const names = kept.get(section);
        if (!names) return [];
        const used = entriesOf(entries).filter(([name]) => names.has(name));
        return [[section, Object.fromEntries(used.map(([name]) => [name, names.get(name)]))]];
      }),
    );
  }

  return { copy, copyFields, copyKeptComponents };
}
