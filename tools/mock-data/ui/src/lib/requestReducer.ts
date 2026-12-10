/*
 * Renaming a table or column also renames what points at it (foreign keys and per-parent rows), so a
 * rename never leaves the schema broken. Removing a table does not: the issues then show the user
 * which keys still point at it.
 */
import type {
  Column,
  MockDataRequest,
  Options,
  Output,
  Rows,
  Table,
} from '@goblin/tool-mock-data-shared/schema';
import { addedColumn, newTable } from '#/lib/defaults.ts';

export type RequestAction =
  | { type: 'replace'; request: MockDataRequest }
  | { type: 'addTable' }
  | { type: 'removeTable'; table: number }
  | { type: 'renameTable'; table: number; name: string }
  | { type: 'setRows'; table: number; rows: Rows }
  | { type: 'addColumn'; table: number }
  | { type: 'removeColumn'; table: number; column: number }
  | { type: 'updateColumn'; table: number; column: number; patch: Partial<Column> }
  | { type: 'setOptions'; patch: Partial<Options> }
  | { type: 'setOutput'; output: Output };

export function requestReducer(state: MockDataRequest, action: RequestAction): MockDataRequest {
  switch (action.type) {
    case 'replace':
      return action.request;
    case 'setOptions':
      return { ...state, options: { ...state.options, ...action.patch } };
    case 'setOutput':
      return { ...state, output: action.output };
    default:
      return { ...state, schema: { tables: tablesReducer(state.schema.tables, action) } };
  }
}

function tablesReducer(tables: Table[], action: RequestAction): Table[] {
  switch (action.type) {
    case 'addTable':
      return [...tables, newTable(tables)];
    case 'removeTable':
      return tables.filter((_, index) => index !== action.table);
    case 'renameTable':
      return renameTable(tables, action.table, action.name);
    case 'setRows':
      return updateTable(tables, action.table, (table) => ({ ...table, rows: action.rows }));
    case 'addColumn':
      return updateTable(tables, action.table, (table) => ({
        ...table,
        columns: [...table.columns, addedColumn(table)],
      }));
    case 'removeColumn':
      return updateTable(tables, action.table, (table) => ({
        ...table,
        columns: table.columns.filter((_, index) => index !== action.column),
      }));
    case 'updateColumn':
      return updateTable(tables, action.table, (table) =>
        updateColumn(table, action.column, action.patch),
      );
    default:
      return tables;
  }
}

function updateTable(tables: Table[], index: number, update: (table: Table) => Table): Table[] {
  return tables.map((table, current) => (current === index ? update(table) : table));
}

function renameTable(tables: Table[], index: number, name: string): Table[] {
  const previous = tables[index].name;
  return tables.map((table, current) => ({
    ...table,
    name: current === index ? name : table.name,
    columns: table.columns.map((column) =>
      column.type.kind === 'foreignKey' && column.type.table === previous
        ? { ...column, type: { ...column.type, table: name } }
        : column,
    ),
  }));
}

function updateColumn(table: Table, index: number, patch: Partial<Column>): Table {
  const previous = table.columns[index].name;
  const rows =
    patch.name !== undefined && table.rows.mode === 'perParent' && table.rows.column === previous
      ? { ...table.rows, column: patch.name }
      : table.rows;
  return {
    ...table,
    rows,
    columns: table.columns.map((column, current) =>
      current === index ? { ...column, ...patch } : column,
    ),
  };
}
