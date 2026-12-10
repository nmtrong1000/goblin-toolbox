import { useTranslation } from 'react-i18next';
import type { Table } from '@goblin/tool-mock-data-shared/schema';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { NumberField } from '#/components/NumberField.tsx';
import { useSchemaContext } from '#/hooks/useSchemaContext.ts';

type RowCountFieldProps = {
  table: number;
  value: Table;
  invalid: boolean;
  describedBy?: string;
};

export function RowCountField({ table, value, invalid, describedBy }: RowCountFieldProps) {
  const { t } = useTranslation('mock-data');
  const { dispatch } = useSchemaContext();
  const { rows } = value;
  const foreignKeys = value.columns.filter(
    (column) => column.type.kind === 'foreignKey' && column.type.table !== value.name,
  );
  const field = { invalid, describedBy };
  const setRows = (next: Table['rows']) => dispatch({ type: 'setRows', table, rows: next });
  const parent =
    rows.mode === 'perParent'
      ? value.columns.find((column) => column.name === rows.column)?.type
      : undefined;

  function changeMode(mode: 'fixed' | 'perParent') {
    if (mode === 'fixed') setRows({ mode: 'fixed', count: 10 });
    else setRows({ mode: 'perParent', column: foreignKeys[0]?.name ?? '', min: 0, max: 3 });
  }

  return (
    <div className="mock-data-rows">
      <SegmentedControl
        choices={[
          { value: 'fixed', label: t('rowsFixed') },
          { value: 'perParent', label: t('rowsPerParent') },
        ]}
        legend={t('rowsLegend', { table: value.name })}
        name={`mock-data-rows-${table}`}
        onChange={changeMode}
        value={rows.mode}
      />
      {rows.mode === 'fixed' ? (
        <NumberField
          {...field}
          label={t('rowCount')}
          onChange={(count) => setRows({ mode: 'fixed', count })}
          value={rows.count}
        />
      ) : (
        <div className="mock-data-options">
          <label className="mock-data-field">
            <span className="mock-data-field-label">{t('perParentColumn')}</span>
            <select
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              className="mock-data-input"
              onChange={(event) => setRows({ ...rows, column: event.target.value })}
              value={rows.column}
            >
              {!foreignKeys.some((column) => column.name === rows.column) && (
                <option value={rows.column}>{rows.column || '—'}</option>
              )}
              {foreignKeys.map((column) => (
                <option key={column.name} value={column.name}>
                  {column.name}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            {...field}
            label={t('perParentMin')}
            onChange={(min) => setRows({ ...rows, min })}
            value={rows.min}
          />
          <NumberField
            {...field}
            label={t('perParentMax')}
            onChange={(max) => setRows({ ...rows, max })}
            value={rows.max}
          />
          {parent?.kind === 'foreignKey' && (
            <p className="mock-data-hint">{t('perParentHint', { parent: parent.table })}</p>
          )}
        </div>
      )}
    </div>
  );
}
