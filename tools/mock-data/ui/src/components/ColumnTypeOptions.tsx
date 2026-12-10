import { useTranslation } from 'react-i18next';
import type { ColumnType } from '@goblin/tool-mock-data-shared/schema';
import { EnumValuesField } from '#/components/EnumValuesField.tsx';
import { KeyTypeOptions } from '#/components/KeyTypeOptions.tsx';
import { NumberField } from '#/components/NumberField.tsx';

type ColumnTypeOptionsProps = {
  type: ColumnType;
  onChange: (type: ColumnType) => void;
  invalid: boolean;
  describedBy?: string;
};

export function ColumnTypeOptions({
  type,
  onChange,
  invalid,
  describedBy,
}: ColumnTypeOptionsProps) {
  const { t } = useTranslation('mock-data');
  const field = { invalid, describedBy };
  const number = (key: string, value: number, set: (next: number) => void, step = 1) => (
    <NumberField {...field} label={t(`option.${key}`)} onChange={set} step={step} value={value} />
  );
  const date = (key: 'from' | 'to', value: string, set: (next: string) => void) => (
    <label className="mock-data-field">
      <span className="mock-data-field-label">{t(`option.${key}`)}</span>
      <input
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="mock-data-input"
        onChange={(event) => set(event.target.value)}
        type="date"
        value={value}
      />
    </label>
  );

  switch (type.kind) {
    case 'primaryKey':
    case 'foreignKey':
      return <KeyTypeOptions {...field} onChange={onChange} type={type} />;
    case 'integer':
      return (
        <div className="mock-data-options">
          {number('min', type.min, (min) => onChange({ ...type, min }))}
          {number('max', type.max, (max) => onChange({ ...type, max }))}
        </div>
      );
    case 'decimal':
      return (
        <div className="mock-data-options">
          {number('min', type.min, (min) => onChange({ ...type, min }), 0.01)}
          {number('max', type.max, (max) => onChange({ ...type, max }), 0.01)}
          {number('decimals', type.decimals, (decimals) => onChange({ ...type, decimals }))}
        </div>
      );
    case 'date':
    case 'datetime':
      return (
        <div className="mock-data-options">
          {date('from', type.from, (from) => onChange({ ...type, from }))}
          {date('to', type.to, (to) => onChange({ ...type, to }))}
        </div>
      );
    case 'string':
      return (
        <div className="mock-data-options">
          {number('minLength', type.minLength, (minLength) => onChange({ ...type, minLength }))}
          {number('maxLength', type.maxLength, (maxLength) => onChange({ ...type, maxLength }))}
        </div>
      );
    case 'enum':
      return (
        <div className="mock-data-options">
          <EnumValuesField
            {...field}
            onChange={(values) => onChange({ kind: 'enum', values })}
            values={type.values}
          />
        </div>
      );
    case 'constant':
      return (
        <div className="mock-data-options">
          <label className="mock-data-field mock-data-field-wide">
            <span className="mock-data-field-label">{t('option.value')}</span>
            <input
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              className="mock-data-input"
              onChange={(event) => onChange({ kind: 'constant', value: event.target.value })}
              value={type.value}
            />
          </label>
        </div>
      );
    default:
      return null;
  }
}
