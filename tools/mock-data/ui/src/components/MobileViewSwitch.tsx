import { useTranslation } from 'react-i18next';

export type MobileView = 'schema' | 'output';

type MobileViewSwitchProps = {
  view: MobileView;
  onChange: (view: MobileView) => void;
};

export function MobileViewSwitch({ view, onChange }: MobileViewSwitchProps) {
  const { t } = useTranslation('mock-data');

  return (
    <div className="mock-data-mobile-tabs">
      <button aria-pressed={view === 'schema'} onClick={() => onChange('schema')} type="button">
        {t('mobileSchema')}
      </button>
      <button aria-pressed={view === 'output'} onClick={() => onChange('output')} type="button">
        {t('mobileOutput')}
      </button>
    </div>
  );
}
