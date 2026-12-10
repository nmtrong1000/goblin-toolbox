/*
 * Only requests that pass the Zod schema are saved, so a half-typed field (an empty number, a name
 * with a space) never replaces the last good copy; a saved copy that no longer parses is ignored.
 */
import { mockDataRequestSchema, type MockDataRequest } from '@goblin/tool-mock-data-shared/schema';

const key = 'goblin.mock-data.request';

export function parseRequest(text: string): MockDataRequest | undefined {
  try {
    const parsed = mockDataRequestSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function loadRequest(): MockDataRequest | undefined {
  try {
    const text = window.localStorage.getItem(key);
    return text ? parseRequest(text) : undefined;
  } catch {
    return undefined;
  }
}

export function saveRequest(request: MockDataRequest) {
  if (!mockDataRequestSchema.safeParse(request).success) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(request));
  } catch {
    return;
  }
}
