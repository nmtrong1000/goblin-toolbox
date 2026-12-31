import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-openapi-slicer-shared/limits';
import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import { OperationRow } from '#/components/OperationRow.tsx';
import { filterOperations, operationKey } from '#/lib/operationList.ts';

type OperationListProps = {
  operations: readonly Operation[];
  selected: readonly Operation[];
  onToggle: (operation: Operation) => void;
  onClearSelection: () => void;
};

export function OperationList(props: OperationListProps) {
  const { operations, selected, onToggle, onClearSelection } = props;
  const { t } = useTranslation('openapi-slicer');
  const [query, setQuery] = useState('');
  const filter = useRef<HTMLInputElement>(null);
  const shown = filterOperations(operations, query);
  const keys = new Set(selected.map(operationKey));
  const full = selected.length >= limits.operations;

  return (
    <>
      <label className="openapi-slicer-field">
        <span className="openapi-slicer-field-label">{t('filterLabel')}</span>
        <input
          className="openapi-slicer-input"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('filterPlaceholder')}
          ref={filter}
          type="search"
          value={query}
        />
      </label>
      <div className="openapi-slicer-counts">
        <p role="status">
          {t(query.trim() ? 'shownCount' : 'operationCount', {
            count: operations.length,
            shown: shown.length,
            selected: selected.length,
          })}
        </p>
        <button
          className="openapi-slicer-link-button"
          disabled={selected.length === 0}
          onClick={() => {
            onClearSelection();
            filter.current?.focus();
          }}
          type="button"
        >
          {t('clearSelection')}
        </button>
      </div>
      <p className="openapi-slicer-limit" id="openapi-slicer-limit" role="status">
        {full && t('operationLimit', { count: limits.operations })}
      </p>
      {shown.length === 0 ? (
        <p className="openapi-slicer-hint" role="status">
          {t(operations.length === 0 ? 'noOperations' : 'noMatch')}
        </p>
      ) : (
        <ul className="openapi-slicer-operations">
          {shown.map((operation) => {
            const key = operationKey(operation);
            const checked = keys.has(key);
            return (
              <OperationRow
                checked={checked}
                disabled={full && !checked}
                key={key}
                onToggle={onToggle}
                operation={operation}
              />
            );
          })}
        </ul>
      )}
    </>
  );
}
