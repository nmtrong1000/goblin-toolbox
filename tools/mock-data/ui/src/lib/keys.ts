/*
 * React keys for tables and columns live beside the request, never in it, so they are not saved,
 * exported or sent to the API. Names cannot be keys: they change while typing and may repeat.
 */
import type { MockDataRequest } from '@goblin/tool-mock-data-shared/schema';
import { type RequestAction, requestReducer } from '#/lib/requestReducer.ts';

export type Keys = { tables: number[]; columns: number[][]; next: number };

export type KeyedRequest = { request: MockDataRequest; keys: Keys };

export function keysFor(request: MockDataRequest, start = 0): Keys {
  let next = start;
  const tables = request.schema.tables.map(() => next++);
  const columns = request.schema.tables.map((table) => table.columns.map(() => next++));
  return { tables, columns, next };
}

export function keyedReducer(state: KeyedRequest, action: RequestAction): KeyedRequest {
  const request = requestReducer(state.request, action);
  return { request, keys: updateKeys(state.keys, action, request) };
}

function updateKeys(keys: Keys, action: RequestAction, request: MockDataRequest): Keys {
  const { tables, columns, next } = keys;
  switch (action.type) {
    case 'replace':
      return keysFor(request, next);
    case 'addTable': {
      const added = request.schema.tables.at(-1)?.columns.length ?? 0;
      const columnKeys = Array.from({ length: added }, (_, index) => next + 1 + index);
      return {
        tables: [...tables, next],
        columns: [...columns, columnKeys],
        next: next + 1 + added,
      };
    }
    case 'removeTable':
      return {
        tables: tables.filter((_, index) => index !== action.table),
        columns: columns.filter((_, index) => index !== action.table),
        next,
      };
    case 'addColumn':
      return {
        tables,
        columns: columns.map((list, index) => (index === action.table ? [...list, next] : list)),
        next: next + 1,
      };
    case 'removeColumn':
      return {
        tables,
        columns: columns.map((list, index) =>
          index === action.table ? list.filter((_, column) => column !== action.column) : list,
        ),
        next,
      };
    default:
      return keys;
  }
}
