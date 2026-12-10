import { Settings2 } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Options } from '@goblin/tool-mock-data-shared/schema';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { type DismissReason, useDismiss } from '@goblin/ui-kit/hooks/useDismiss';
import { SeedField } from '#/components/SeedField.tsx';

type RunOptionsProps = {
  options: Options;
  seedInvalid: boolean;
  onOptions: (patch: Partial<Options>) => void;
};

const panelId = 'mock-data-run-options';

export function RunOptions({ options, seedInvalid, onOptions }: RunOptionsProps) {
  const { t } = useTranslation('mock-data');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback((reason: DismissReason) => {
    setOpen(false);
    if (reason === 'escape') trigger.current?.focus();
  }, []);
  useDismiss(root, open, close, { outsideClick: true, outsideEvent: 'click' });

  return (
    <div className="mock-data-run" ref={root}>
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-invalid={seedInvalid || undefined}
        className="mock-data-button mock-data-run-toggle"
        onClick={() => setOpen(!open)}
        ref={trigger}
        type="button"
      >
        <Settings2 aria-hidden="true" size={18} />
        {t('runOptions')}
      </button>
      {open && (
        <div
          aria-label={t('runOptions')}
          className="mock-data-run-options"
          id={panelId}
          role="group"
        >
          <SeedField
            invalid={seedInvalid}
            onChange={(seed) => onOptions({ seed })}
            seed={options.seed}
          />
          <SegmentedControl
            choices={[
              { value: 'en', label: t('localeEn') },
              { value: 'vi', label: t('localeVi') },
            ]}
            legend={t('dataLocale')}
            name="mock-data-locale"
            onChange={(locale) => onOptions({ locale })}
            value={options.locale}
          />
        </div>
      )}
    </div>
  );
}
