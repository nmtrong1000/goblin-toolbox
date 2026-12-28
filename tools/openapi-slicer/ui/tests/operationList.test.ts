import { describe, expect, it } from 'vitest';
import { filterOperations, operationKey } from '#/lib/operationList.ts';

const operations = [
  { method: 'get', path: '/pets', operationId: 'listPets', summary: 'List pets' },
  { method: 'post', path: '/orders' },
] as const;

describe('operationKey', () => {
  it('is made of the method and the path', () => {
    expect(operationKey(operations[1])).toBe('post /orders');
  });
});

describe('filterOperations', () => {
  it.each(['GET', '/PETS', 'listpets', 'List p', '  listPets '])('finds by %s', (query) => {
    expect(filterOperations(operations, query)).toEqual([operations[0]]);
  });

  it('keeps all for an empty query and none for an unknown one', () => {
    expect(filterOperations(operations, '')).toHaveLength(2);
    expect(filterOperations(operations, 'nothing')).toEqual([]);
  });
});
