import { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { limits, type Table } from '@goblin/tool-mock-data-shared/schema';
import { ColumnRow } from '#/components/ColumnRow.tsx';
import { IssueText } from '#/components/IssueText.tsx';
import { RowCountField } from '#/components/RowCountField.tsx';
import { useSchemaContext } from '#/hooks/useSchemaContext.ts';
import { issuesAt } from '#/lib/issues.ts';

type TableCardProps = { index: number; table: Table; columnKeys: number[]; canRemove: boolean };

export function TableCard({ index, table, columnKeys, canRemove }: TableCardProps) {
  const { t } = useTranslation('mock-data');
  const { dispatch, issues } = useSchemaContext();
  const card = useRef<HTMLElement>(null);
  const own = issuesAt(issues, index);
  const issueId = `mock-data-issue-${index}`;
  const describedBy = own.length > 0 ? issueId : undefined;
  const full = table.columns.length >= limits.columns;

  function removeColumn(column: number) {
    dispatch({ type: 'removeColumn', table: index, column });
    window.requestAnimationFrame(() => {
      const names = card.current?.querySelectorAll<HTMLInputElement>('.mock-data-column-name');
      const next = names?.[Math.min(column, names.length - 1)];
      (next ?? card.current?.querySelector<HTMLButtonElement>('.mock-data-add-column'))?.focus();
    });
  }

  return (
    <article className="mock-data-table" ref={card}>
      <header className="mock-data-table-header">
        <label className="mock-data-field mock-data-table-name">
          <span className="mock-data-field-label">{t('tableName')}</span>
          <input
            aria-describedby={describedBy}
            aria-invalid={own.some((issue) => issue.field === 'name') || undefined}
            className="mock-data-input"
            onChange={(event) =>
              dispatch({ type: 'renameTable', table: index, name: event.target.value })
            }
            spellCheck={false}
            value={table.name}
          />
        </label>
        {canRemove && (
          <button
            aria-label={t('removeTable', { table: table.name })}
            className="mock-data-remove-table"
            onClick={() => dispatch({ type: 'removeTable', table: index })}
            type="button"
          >
            <Trash2 aria-hidden="true" size={16} />
            {t('removeTableButton')}
          </button>
        )}
      </header>
      <RowCountField
        describedBy={describedBy}
        invalid={own.some((issue) => issue.field === 'rows')}
        table={index}
        value={table}
      />
      <IssueText id={issueId} issues={own} />
      <h3 className="mock-data-columns-heading">{t('columnsHeading')}</h3>
      <div aria-hidden="true" className="mock-data-column-head">
        <span>{t('columnNameHeading')}</span>
        <span>{t('columnTypeHeading')}</span>
      </div>
      <ul className="mock-data-columns">
        {table.columns.map((column, columnIndex) => (
          <ColumnRow
            column={column}
            index={columnIndex}
            key={columnKeys[columnIndex]}
            onRemove={() => removeColumn(columnIndex)}
            table={index}
            tableName={table.name}
          />
        ))}
      </ul>
      <button
        className="mock-data-link-button mock-data-add-column"
        disabled={full}
        onClick={() => dispatch({ type: 'addColumn', table: index })}
        title={full ? t('columnLimit', { count: limits.columns }) : undefined}
        type="button"
      >
        <Plus aria-hidden="true" size={16} />
        {t('addColumn')}
      </button>
    </article>
  );
}
