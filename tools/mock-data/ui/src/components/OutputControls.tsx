import { useTranslation } from 'react-i18next';
import type { Output, SqlDialect, XmlColumns } from '@goblin/tool-mock-data-shared/schema';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';

type OutputControlsProps = {
  output: Output;
  tableNames: string[];
  csvTable: number;
  onOutput: (output: Output) => void;
  onCsvTable: (table: number) => void;
};

const dialects: SqlDialect[] = ['mysql', 'postgresql', 'mssql'];

export function OutputControls({
  output,
  tableNames,
  csvTable,
  onOutput,
  onCsvTable,
}: OutputControlsProps) {
  const { t } = useTranslation('mock-data');

  if (output.format === 'xml') {
    return (
      <div className="mock-data-output-controls">
        <SegmentedControl<XmlColumns>
          choices={[
            { value: 'elements', label: t('xmlElements') },
            { value: 'attributes', label: t('xmlAttributes') },
          ]}
          legend={t('xmlColumns')}
          name="mock-data-xml-columns"
          onChange={(columns) => onOutput({ format: 'xml', columns })}
          value={output.columns}
        />
      </div>
    );
  }
  if (output.format === 'sql') {
    return (
      <div className="mock-data-output-controls">
        <SegmentedControl<SqlDialect>
          choices={dialects.map((dialect) => ({ value: dialect, label: t(`dialect.${dialect}`) }))}
          legend={t('sqlDialect')}
          name="mock-data-sql-dialect"
          onChange={(dialect) => onOutput({ format: 'sql', dialect })}
          value={output.dialect}
        />
      </div>
    );
  }
  if (output.format === 'csv') {
    return (
      <div className="mock-data-output-controls">
        <label className="mock-data-field">
          <span className="mock-data-field-label">{t('csvTable')}</span>
          <select
            className="mock-data-input"
            onChange={(event) => onCsvTable(Number(event.target.value))}
            value={csvTable}
          >
            {tableNames.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }
  return null;
}
