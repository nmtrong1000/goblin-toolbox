import { useTranslation } from 'react-i18next';
import type { Column } from '@goblin/tool-mock-data-shared/schema';
import { ColumnTypeOptions } from '#/components/ColumnTypeOptions.tsx';
import { NumberField } from '#/components/NumberField.tsx';

type ColumnOptionsProps = {
  id: string;
  column: Column;
  describedBy?: string;
  invalidType: boolean;
  invalidNull: boolean;
  onChange: (patch: Partial<Column>) => void;
};

export function ColumnOptions({
  id,
  column,
  describedBy,
  invalidType,
  invalidNull,
  onChange,
}: ColumnOptionsProps) {
  const { t } = useTranslation('mock-data');

  return (
    <div className="mock-data-column-options" id={id}>
      <ColumnTypeOptions
        describedBy={describedBy}
        invalid={invalidType}
        onChange={(type) => onChange({ type })}
        type={column.type}
      />
      {column.type.kind !== 'primaryKey' && (
        <div className="mock-data-flags">
          <label className="mock-data-check">
            <input
              checked={column.nullable}
              onChange={(event) =>
                onChange({
                  nullable: event.target.checked,
                  nullPercent:
                    event.target.checked && column.nullPercent === 0 ? 10 : column.nullPercent,
                })
              }
              type="checkbox"
            />
            {t('nullable')}
          </label>
          {column.nullable && (
            <NumberField
              className="mock-data-field-tiny"
              describedBy={describedBy}
              invalid={invalidNull}
              label={t('nullPercent')}
              onChange={(nullPercent) => onChange({ nullPercent })}
              value={column.nullPercent}
            />
          )}
          <label className="mock-data-check">
            <input
              aria-describedby={describedBy}
              checked={column.unique}
              onChange={(event) => onChange({ unique: event.target.checked })}
              type="checkbox"
            />
            {t('unique')}
          </label>
        </div>
      )}
    </div>
  );
}
