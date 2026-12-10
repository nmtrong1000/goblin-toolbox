import { json } from '@codemirror/lang-json';
import { sql, MySQL, MSSQL, PostgreSQL } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import type { Output } from '@goblin/tool-mock-data-shared/schema';

const extensions = {
  json: [json()],
  xml: [xml()],
  csv: [EditorView.lineWrapping],
  mysql: [sql({ dialect: MySQL })],
  postgresql: [sql({ dialect: PostgreSQL })],
  mssql: [sql({ dialect: MSSQL })],
} satisfies Record<string, Extension[]>;

export function languageFor(output: Output): Extension[] {
  return output.format === 'sql' ? extensions[output.dialect] : extensions[output.format];
}
