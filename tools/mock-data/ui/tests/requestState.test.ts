import { afterEach, describe, expect, it, vi } from 'vitest';
import { newColumn, sampleRequest } from '@goblin/tool-mock-data-shared/sample';
import { collectIssues, issuesAt } from '#/lib/issues.ts';
import { keyedReducer, keysFor } from '#/lib/keys.ts';
import { requestReducer } from '#/lib/requestReducer.ts';
import { loadRequest, parseRequest, saveRequest } from '#/lib/storage.ts';

describe('requestReducer', () => {
  it('renames a table together with the foreign keys that point at it', () => {
    const next = requestReducer(sampleRequest('en'), {
      type: 'renameTable',
      table: 0,
      name: 'people',
    });
    expect(next.schema.tables[0].name).toBe('people');
    expect(next.schema.tables[2].columns[1].type).toEqual({ kind: 'foreignKey', table: 'people' });
    expect(collectIssues(next)).toEqual([]);
  });

  it('renames a column together with the per-parent rows that use it', () => {
    const next = requestReducer(sampleRequest('en'), {
      type: 'updateColumn',
      table: 2,
      column: 1,
      patch: { name: 'buyer_id' },
    });
    expect(next.schema.tables[2].rows).toMatchObject({ mode: 'perParent', column: 'buyer_id' });
  });

  it('adds tables and columns with free names', () => {
    let state = requestReducer(sampleRequest('en'), { type: 'addTable' });
    state = requestReducer(state, { type: 'addTable' });
    expect(state.schema.tables.slice(3).map((table) => table.name)).toEqual(['table_1', 'table_2']);
    state = requestReducer(state, { type: 'addColumn', table: 3 });
    state = requestReducer(state, { type: 'addColumn', table: 3 });
    expect(state.schema.tables[3].columns.map((column) => column.name)).toEqual([
      'id',
      'column_1',
      'column_2',
    ]);
  });

  it('removes a table and leaves the dangling key for the user to see', () => {
    const next = requestReducer(sampleRequest('en'), { type: 'removeTable', table: 1 });
    expect(next.schema.tables.map((table) => table.name)).toEqual(['users', 'orders']);
    expect(issuesAt(collectIssues(next), 1, 2)).toEqual([
      { code: 'UNKNOWN_TABLE', table: 1, column: 2, field: 'type' },
    ]);
  });
});

describe('collectIssues', () => {
  it('flags values the API would reject next to their field', () => {
    const request = sampleRequest('en');
    request.schema.tables[0].name = 'my users';
    request.schema.tables[1].columns[3] = newColumn('stock', {
      kind: 'integer',
      min: Number.NaN,
      max: 5,
    });
    expect(collectIssues(request)).toEqual([
      { code: 'INVALID_NAME', table: 0, column: undefined, field: 'name' },
      { code: 'INVALID_VALUE', table: 1, column: 3, field: 'type' },
      { code: 'UNKNOWN_TABLE', table: 2, column: 1, field: 'type' },
      { code: 'PER_PARENT_COLUMN', table: 2, field: 'rows' },
    ]);
  });
});

describe('keyedReducer', () => {
  it('keeps the keys of the rows that stay and never reuses a key', () => {
    const request = sampleRequest('en');
    let state = { request, keys: keysFor(request) };
    const usersColumns = state.keys.columns[0];
    state = keyedReducer(state, { type: 'removeColumn', table: 0, column: 1 });
    expect(state.keys.columns[0]).toEqual([usersColumns[0], ...usersColumns.slice(2)]);
    state = keyedReducer(state, { type: 'removeTable', table: 1 });
    state = keyedReducer(state, { type: 'addTable' });
    state = keyedReducer(state, { type: 'addColumn', table: 0 });
    state = keyedReducer(state, { type: 'renameTable', table: 0, name: 'people' });
    const all = [...state.keys.tables, ...state.keys.columns.flat()];
    expect(new Set(all).size).toBe(all.length);
    expect(state.keys.tables).toHaveLength(state.request.schema.tables.length);
    state.request.schema.tables.forEach((table, index) =>
      expect(state.keys.columns[index]).toHaveLength(table.columns.length),
    );
  });
});

describe('seed issues', () => {
  it('flags a seed the API would reject', () => {
    const request = sampleRequest('en');
    for (const seed of [-1, 1.5, 2147483648]) {
      request.options.seed = seed;
      expect(collectIssues(request)).toEqual([{ code: 'INVALID_VALUE', table: -1, field: 'seed' }]);
    }
    request.options.seed = 2147483647;
    expect(collectIssues(request)).toEqual([]);
  });
});

describe('storage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves only valid requests and reads them back', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
    });
    const invalid = sampleRequest('vi');
    invalid.schema.tables[0].name = '';
    saveRequest(invalid);
    expect(loadRequest()).toBeUndefined();

    saveRequest(sampleRequest('vi'));
    expect(loadRequest()).toEqual(sampleRequest('vi'));
  });

  it('rejects files that are not a request', () => {
    expect(parseRequest('not json')).toBeUndefined();
    expect(parseRequest('{"schema":{"tables":[]}}')).toBeUndefined();
    expect(parseRequest(JSON.stringify(sampleRequest('en')))).toEqual(sampleRequest('en'));
  });
});
