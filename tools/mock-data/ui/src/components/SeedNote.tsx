import { useTranslation } from 'react-i18next';

type SeedNoteProps = { seed: number; onReuse: () => void };

export function SeedNote({ seed, onReuse }: SeedNoteProps) {
  const { t } = useTranslation('mock-data');

  return (
    <p className="mock-data-seed-note">
      <span>{t('seedUsed', { seed })}</span>
      <button className="mock-data-link-button" onClick={onReuse} type="button">
        {t('useSeed')}
      </button>
    </p>
  );
}
