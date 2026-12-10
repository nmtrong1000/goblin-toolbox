/*
 * Dialect notes, checked against MySQL 8, PostgreSQL 16 and SQL Server 2022:
 * - MSSQL allows at most 1000 rows in one VALUES list, so every dialect splits at 1000.
 * - MSSQL needs IDENTITY_INSERT to write explicit ids into an IDENTITY column, and fails with
 *   error 8106 on a table without one, so the SET only runs when OBJECTPROPERTY says it has one.
 * - PostgreSQL needs OVERRIDING SYSTEM VALUE for GENERATED ALWAYS identity columns, and its
 *   sequence does not move when ids are given, so setval() follows each table. For a column
 *   without a sequence pg_get_serial_sequence() is NULL and setval() returns NULL without error.
 * - MSSQL reads 'YYYY-MM-DD HH:MM:SS', and 'YYYY-MM-DD' in a DATETIME column, by the session's
 *   DATEFORMAT; 'YYYY-MM-DDTHH:MM:SS' and 'YYYYMMDD' read the same under every DATEFORMAT.
 */
import type { Dataset, DatasetColumn, DatasetTable, Value } from '#/dataset.ts';
import { cellText, visibleRows, type FormatOptions } from '#/format/cells.ts';
import type { SqlDialect } from '#/schema.ts';

const batchSize = 1000;

type Dialect = {
  name: (identifier: string) => string;
  text: (value: string) => string;
  boolean: (value: boolean) => string;
  date: (iso: string) => string;
  datetime: (iso: string) => string;
};

const dialects: Record<SqlDialect, Dialect> = {
  mysql: {
    name: (identifier) => `\`${identifier}\``,
    text: (value) => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`,
    boolean: (value) => (value ? '1' : '0'),
    date: (iso) => `'${iso}'`,
    datetime: (iso) => `'${iso.slice(0, 10)} ${iso.slice(11, 19)}'`,
  },
  postgresql: {
    name: (identifier) => `"${identifier}"`,
    text: (value) => `'${value.replaceAll("'", "''")}'`,
    boolean: (value) => (value ? 'TRUE' : 'FALSE'),
    date: (iso) => `'${iso}'`,
    datetime: (iso) => `'${iso.slice(0, 10)} ${iso.slice(11, 19)}'`,
  },
  mssql: {
    name: (identifier) => `[${identifier}]`,
    text: (value) => `N'${value.replaceAll("'", "''")}'`,
    boolean: (value) => (value ? '1' : '0'),
    date: (iso) => `'${iso.replaceAll('-', '')}'`,
    datetime: (iso) => `'${iso.slice(0, 19)}'`,
  },
};

export function formatSql(
  dataset: Dataset,
  dialectName: SqlDialect,
  options: FormatOptions,
): string {
  const dialect = dialects[dialectName];
  const blocks: string[] = [];
  for (const index of dataset.insertOrder) {
    const table = dataset.tables[index];
    const rows = visibleRows(table, options.rowLimit);
    if (rows.length > 0)
      blocks.push(tableStatements(table, rows, dialect, dialectName, options.pretty));
  }
  if (blocks.length === 0) return '';
  return `${blocks.join(options.pretty ? '\n\n' : '\n')}\n`;
}

function tableStatements(
  table: DatasetTable,
  rows: Value[][],
  dialect: Dialect,
  dialectName: SqlDialect,
  pretty: boolean,
): string {
  const tableName = dialect.name(table.name);
  const columns = table.columns
    .map((column) => dialect.name(column.name))
    .join(pretty ? ', ' : ',');
  const identity = table.columns.find((column) => column.identity);
  const override = identity && dialectName === 'postgresql' ? ' OVERRIDING SYSTEM VALUE' : '';
  const statements: string[] = [];
  const hasIdentity = `IF OBJECTPROPERTY(OBJECT_ID(N'${tableName.replaceAll("'", "''")}'), 'TableHasIdentity') = 1`;
  if (identity && dialectName === 'mssql')
    statements.push(`${hasIdentity} SET IDENTITY_INSERT ${tableName} ON;`);
  for (let start = 0; start < rows.length; start += batchSize) {
    const values = rows
      .slice(start, start + batchSize)
      .map(
        (row) =>
          `(${row.map((value, i) => literal(value, table.columns[i], dialect)).join(pretty ? ', ' : ',')})`,
      );
    const head = `INSERT INTO ${tableName} (${columns})${override} VALUES`;
    statements.push(
      pretty ? `${head}\n  ${values.join(',\n  ')};` : `${head} ${values.join(',')};`,
    );
  }
  if (identity && dialectName === 'mssql')
    statements.push(`${hasIdentity} SET IDENTITY_INSERT ${tableName} OFF;`);
  if (identity && dialectName === 'postgresql') {
    const key = dialect.name(identity.name);
    const sequence = `pg_get_serial_sequence('${tableName.replaceAll("'", "''")}', '${identity.name}')`;
    statements.push(`SELECT setval(${sequence}, (SELECT MAX(${key}) FROM ${tableName}));`);
  }
  return statements.join('\n');
}

function literal(value: Value, column: DatasetColumn, dialect: Dialect): string {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return dialect.boolean(value);
  if (column.kind === 'datetime' && typeof value === 'string') return dialect.datetime(value);
  if (column.kind === 'date' && typeof value === 'string') return dialect.date(value);
  if (typeof value === 'number') return cellText(value, column);
  return dialect.text(value);
}
