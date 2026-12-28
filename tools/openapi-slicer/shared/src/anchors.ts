/*
 * For each anchor name: the components that contain it, by the value of the component, in the order
 * of the document. It walks with its own stack and visits a value once, because the unused parts of
 * a document can be nested very deep, and YAML aliases can make them endless.
 */
import type { OpenApiDocument } from '#/document.ts';
import { entriesOf, getOwn } from '#/values.ts';

export type ComponentName = { section: string; name: string };

export function findAnchors(document: OpenApiDocument): Map<string, Map<unknown, ComponentName>> {
  const anchors = new Map<string, Map<unknown, ComponentName>>();
  const seen = new Set<object>();

  for (const [section, entries] of entriesOf(getOwn(document, 'components'))) {
    for (const [name, component] of entriesOf(entries)) {
      const waiting = [component];
      while (waiting.length > 0) {
        const value = waiting.pop();
        if (typeof value !== 'object' || value === null || seen.has(value)) continue;
        seen.add(value);
        for (const anchor of [getOwn(value, '$anchor'), getOwn(value, '$dynamicAnchor')]) {
          if (typeof anchor !== 'string') continue;
          const owners = anchors.get(anchor) ?? new Map<unknown, ComponentName>();
          if (!owners.has(component)) owners.set(component, { section, name });
          anchors.set(anchor, owners);
        }
        for (const child of Object.values(value)) waiting.push(child);
      }
    }
  }
  return anchors;
}
