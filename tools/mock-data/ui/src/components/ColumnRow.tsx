import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Column, ColumnKind } from '@goblin/tool-mock-data-shared/schema';
import { ColumnOptions } from '#/components/ColumnOptions.tsx';
import { ColumnTypeSelect } from '#/components/ColumnTypeSelect.tsx';
import { IssueText } from '#/components/IssueText.tsx';
import { useSchemaContext } from '#/hooks/useSchemaContext.ts';
import { defaultType } from '#/lib/defaults.ts';
import { issuesAt } from '#/lib/issues.ts';

type ColumnRowProps = {
  table: number;
  tableName: string;
  index: number;
  column: Column;
  onRemove: () => void;
};

export function ColumnRow({ table, tableName, index, column, onRemove }: ColumnRowProps) {
  const { t } = useTranslation('mock-data');
  const { dispatch, issues, tables } = useSchemaContext();
  const update = (patch: Partial<Column>) =>
    dispatch({ type: 'updateColumn', table, column: index, patch });
  const own = issuesAt(issues, table, index);
  const issueId = `mock-data-issue-${table}-${index}`;
  const describedBy = own.length > 0 ? issueId : undefined;
  const has = (field: string) => own.some((issue) => issue.field === field);
  const names = { column: column.name || '…', table: tableName };
  const optionsInvalid = has('type') || has('nullable');
  const [open, setOpen] = useState(optionsInvalid);
  const [wasInvalid, setWasInvalid] = useState(optionsInvalid);
  if (optionsInvalid !== wasInvalid) {
    setWasInvalid(optionsInvalid);
    if (optionsInvalid) setOpen(true);
  }
  const optionsId = `mock-data-column-options-${table}-${index}`;

  function changeKind(kind: ColumnKind) {
    const keyFlags = kind === 'primaryKey' ? { nullable: false, unique: false } : {};
    update({ type: defaultType(kind, tables, tableName), ...keyFlags });
  }

  return (
    <li className="mock-data-column">
      <div className="mock-data-column-main">
        <input
          aria-describedby={describedBy}
          aria-invalid={has('name') || undefined}
          aria-label={t('columnName', names)}
          className="mock-data-input mock-data-column-name"
          onChange={(event) => update({ name: event.target.value })}
          spellCheck={false}
          value={column.name}
        />
        <ColumnTypeSelect
          label={t('columnType', names)}
          onChange={changeKind}
          value={column.type.kind}
        />
        <button
          aria-label={t('removeColumn', names)}
          className="mock-data-remove-column"
          onClick={onRemove}
          title={t('removeColumn', names)}
          type="button"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <button
        aria-controls={optionsId}
        aria-expanded={open}
        className="mock-data-column-toggle"
        onClick={() => setOpen(!open)}
        type="button"
      >
        <ChevronRight aria-hidden="true" className="mock-data-chevron" size={16} />
        {t('columnOptions')}
      </button>
      {open && (
        <ColumnOptions
          column={column}
          describedBy={describedBy}
          id={optionsId}
          invalidNull={has('nullable')}
          invalidType={has('type')}
          onChange={update}
        />
      )}
      <IssueText id={issueId} issues={own} />
    </li>
  );
}
