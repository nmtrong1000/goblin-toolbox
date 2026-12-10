import { describe, expect, it } from 'vitest';
import { checkSchema, issueMessage } from '#/checks.ts';
import { newColumn, sampleRequest } from '#/sample.ts';
import type { Schema, Table } from '#/schema.ts';

const id = () => newColumn('id', { kind: 'primaryKey', strategy: 'increment', start: 1 });
const table = (name: string, columns: Table['columns'], count = 5): Table => ({
  name,
  rows: { mode: 'fixed', count },
  columns,
});
const codes = (schema: Schema) => checkSchema(schema).map((issue) => issue.code);

describe('checkSchema', () => {
  it('accepts the sample schema', () => {
    expect(checkSchema(sampleRequest('en').schema)).toEqual([]);
  });

  it('finds duplicate table and column names, ignoring case', () => {
    const schema = {
      tables: [table('users', [id(), newColumn('ID', { kind: 'uuid' })]), table('Users', [id()])],
    };
    expect(checkSchema(schema)).toEqual([
      { code: 'DUPLICATE_COLUMN', table: 0, column: 1, field: 'name' },
      { code: 'DUPLICATE_TABLE', table: 1, field: 'name' },
    ]);
  });

  it('needs exactly one non-nullable primary key', () => {
    expect(codes({ tables: [table('a', [newColumn('x', { kind: 'uuid' })])] })).toEqual([
      'PRIMARY_KEY_COUNT',
    ]);
    expect(codes({ tables: [table('a', [id(), { ...id(), name: 'id2' }])] })).toEqual([
      'PRIMARY_KEY_COUNT',
    ]);
    expect(codes({ tables: [table('a', [{ ...id(), nullable: true }])] })).toEqual([
      'PRIMARY_KEY_FLAGS',
    ]);
  });

  it('checks foreign keys', () => {
    const fk = (name: string, target: string, nullable = false) =>
      newColumn(name, { kind: 'foreignKey', table: target }, { nullable });
    expect(codes({ tables: [table('a', [id(), fk('b_id', 'b')])] })).toEqual(['UNKNOWN_TABLE']);
    expect(codes({ tables: [table('a', [id(), fk('parent_id', 'a')])] })).toEqual([
      'SELF_REFERENCE_NOT_NULLABLE',
    ]);
    expect(codes({ tables: [table('a', [id(), fk('parent_id', 'a', true)])] })).toEqual([]);
  });

  it('rejects cycles between tables, even through a nullable key', () => {
    const schema = {
      tables: [
        table('a', [
          id(),
          newColumn('b_id', { kind: 'foreignKey', table: 'b' }, { nullable: true }),
        ]),
        table('b', [id(), newColumn('a_id', { kind: 'foreignKey', table: 'a' })]),
        table('c', [id(), newColumn('a_id', { kind: 'foreignKey', table: 'a' })]),
      ],
    };
    expect(checkSchema(schema)).toEqual([
      { code: 'REFERENCE_CYCLE', table: 0, column: 1, field: 'type' },
      { code: 'REFERENCE_CYCLE', table: 1, column: 1, field: 'type' },
    ]);
  });

  it('checks per-parent rows', () => {
    const child = (column: string, min = 0, max = 2): Table => ({
      name: 'child',
      rows: { mode: 'perParent', column, min, max },
      columns: [
        id(),
        newColumn('parent_id', { kind: 'foreignKey', table: 'parent' }),
        newColumn('self_id', { kind: 'foreignKey', table: 'child' }, { nullable: true }),
      ],
    });
    const parent = table('parent', [id()]);
    expect(codes({ tables: [parent, child('parent_id')] })).toEqual([]);
    expect(codes({ tables: [parent, child('id')] })).toEqual(['PER_PARENT_COLUMN']);
    expect(codes({ tables: [parent, child('self_id')] })).toEqual(['PER_PARENT_COLUMN']);
    expect(codes({ tables: [parent, child('parent_id', 3, 1)] })).toEqual(['INVALID_RANGE']);
  });

  it('checks ranges', () => {
    const one = (type: Table['columns'][number]['type']) => ({
      tables: [table('a', [id(), newColumn('x', type)])],
    });
    expect(codes(one({ kind: 'integer', min: 5, max: 1 }))).toEqual(['INVALID_RANGE']);
    expect(codes(one({ kind: 'decimal', min: 0.2, max: 0.8, decimals: 0 }))).toEqual([
      'INVALID_RANGE',
    ]);
    expect(codes(one({ kind: 'date', from: '2025-02-01', to: '2025-01-01' }))).toEqual([
      'INVALID_RANGE',
    ]);
    expect(codes(one({ kind: 'string', minLength: 9, maxLength: 3 }))).toEqual(['INVALID_RANGE']);
  });

  it('checks that unique columns can hold every row', () => {
    const unique = (type: Table['columns'][number]['type'], count: number) => ({
      tables: [table('a', [id(), newColumn('x', type, { unique: true })], count)],
    });
    expect(codes(unique({ kind: 'integer', min: 1, max: 10 }, 10))).toEqual([]);
    expect(codes(unique({ kind: 'integer', min: 1, max: 10 }, 11))).toEqual([
      'UNIQUE_TOO_FEW_VALUES',
    ]);
    expect(codes(unique({ kind: 'boolean' }, 3))).toEqual(['UNIQUE_TOO_FEW_VALUES']);
    expect(codes(unique({ kind: 'enum', values: ['a', 'b', 'a'] }, 3))).toEqual([
      'UNIQUE_TOO_FEW_VALUES',
    ]);
    expect(codes(unique({ kind: 'date', from: '2025-01-01', to: '2025-01-03' }, 3))).toEqual([]);
  });

  it('checks unique foreign keys against the parent row count', () => {
    const schema = {
      tables: [
        table('parent', [id()], 2),
        table(
          'child',
          [id(), newColumn('p', { kind: 'foreignKey', table: 'parent' }, { unique: true })],
          3,
        ),
      ],
    };
    expect(codes(schema)).toEqual(['UNIQUE_PARENT_TOO_FEW']);
  });

  it('names the table and column in the API message', () => {
    const schema = {
      tables: [table('a', [id(), newColumn('b_id', { kind: 'foreignKey', table: 'b' })])],
    };
    expect(issueMessage(checkSchema(schema)[0], schema)).toBe(
      'Table "a", column "b_id": the foreign key references a table that does not exist.',
    );
  });
});
