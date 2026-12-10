import { useTranslation } from 'react-i18next';
import type { ColumnType } from '@goblin/tool-mock-data-shared/schema';
import { NumberField } from '#/components/NumberField.tsx';
import { useSchemaContext } from '#/hooks/useSchemaContext.ts';

type KeyType = Extract<ColumnType, { kind: 'primaryKey' | 'foreignKey' }>;

type KeyTypeOptionsProps = {
  type: KeyType;
  onChange: (type: ColumnType) => void;
  invalid: boolean;
  describedBy?: string;
};

export function KeyTypeOptions({ type, onChange, invalid, describedBy }: KeyTypeOptionsProps) {
  const { t } = useTranslation('mock-data');
  const { tables } = useSchemaContext();

  if (type.kind === 'foreignKey') {
    return (
      <div className="mock-data-options">
        <label className="mock-data-field">
          <span className="mock-data-field-label">{t('option.table')}</span>
          <select
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className="mock-data-input"
            onChange={(event) => onChange({ kind: 'foreignKey', table: event.target.value })}
            value={type.table}
          >
            {!tables.some((table) => table.name === type.table) && (
              <option value={type.table}>{type.table}</option>
            )}
            {tables.map((table) => (
              <option key={table.name} value={table.name}>
                {table.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }

  return (
    <div className="mock-data-options">
      <label className="mock-data-field">
        <span className="mock-data-field-label">{t('option.strategy')}</span>
        <select
          className="mock-data-input"
          onChange={(event) =>
            onChange(
              event.target.value === 'uuid'
                ? { kind: 'primaryKey', strategy: 'uuid' }
                : { kind: 'primaryKey', strategy: 'increment', start: 1 },
            )
          }
          value={type.strategy}
        >
          <option value="increment">{t('strategy.increment')}</option>
          <option value="uuid">{t('strategy.uuid')}</option>
        </select>
      </label>
      {type.strategy === 'increment' && (
        <NumberField
          describedBy={describedBy}
          invalid={invalid}
          label={t('option.start')}
          onChange={(start) => onChange({ ...type, start })}
          value={type.start ?? 1}
        />
      )}
    </div>
  );
}
