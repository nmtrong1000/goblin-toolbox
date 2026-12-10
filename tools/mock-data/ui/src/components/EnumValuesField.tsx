import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type EnumValuesFieldProps = {
  values: string[];
  onChange: (values: string[]) => void;
  invalid?: boolean;
  describedBy?: string;
};

function split(text: string): string[] {
  return text
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export function EnumValuesField({ values, onChange, invalid, describedBy }: EnumValuesFieldProps) {
  const { t } = useTranslation('mock-data');
  const [text, setText] = useState(values.join(', '));
  const [shown, setShown] = useState(values);

  if (shown !== values) {
    setShown(values);
    if (split(text).join('\u0000') !== values.join('\u0000')) setText(values.join(', '));
  }

  return (
    <label className="mock-data-field mock-data-field-wide">
      <span className="mock-data-field-label">{t('option.values')}</span>
      <input
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="mock-data-input"
        onChange={(event) => {
          setText(event.target.value);
          onChange(split(event.target.value));
        }}
        placeholder={t('option.valuesHint')}
        value={text}
      />
    </label>
  );
}
