import { useTranslation } from 'react-i18next';

type SeedFieldProps = { seed?: number; invalid: boolean; onChange: (seed?: number) => void };

export function SeedField({ seed, invalid, onChange }: SeedFieldProps) {
  const { t } = useTranslation('mock-data');
  return (
    <div className="mock-data-field mock-data-seed">
      <label className="mock-data-field-label" htmlFor="mock-data-seed">
        {t('seed')}
      </label>
      <input
        aria-describedby={invalid ? 'mock-data-seed-issue' : undefined}
        aria-invalid={invalid || undefined}
        className="mock-data-input mock-data-input-number"
        id="mock-data-seed"
        inputMode="numeric"
        onChange={(event) => {
          const text = event.target.value.trim();
          onChange(text === '' ? undefined : Number(text));
        }}
        placeholder={t('seedRandom')}
        type="number"
        value={seed ?? ''}
      />
      {invalid && (
        <span className="mock-data-seed-issue" id="mock-data-seed-issue">
          {t('seedInvalid')}
        </span>
      )}
    </div>
  );
}
