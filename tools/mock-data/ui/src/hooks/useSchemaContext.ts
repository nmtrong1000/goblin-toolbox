/*
 * The schema editor is four levels deep (panel, table, column, type options), so the reducer's
 * dispatch, the issues and the table names reach the leaves through this context instead of props.
 */
import { createContext, useContext, type Dispatch } from 'react';
import type { Table } from '@goblin/tool-mock-data-shared/schema';
import type { UiIssue } from '#/lib/issues.ts';
import type { RequestAction } from '#/lib/requestReducer.ts';

export type SchemaContextValue = {
  dispatch: Dispatch<RequestAction>;
  issues: UiIssue[];
  tables: Table[];
};

export const SchemaContext = createContext<SchemaContextValue | null>(null);

export function useSchemaContext(): SchemaContextValue {
  const value = useContext(SchemaContext);
  if (!value) throw new Error('useSchemaContext needs a SchemaContext provider');
  return value;
}
