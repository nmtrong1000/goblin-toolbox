import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

type ClearConfirmProps = { onConfirm: () => void; onCancel: () => void };

export function ClearConfirm({ onConfirm, onCancel }: ClearConfirmProps) {
  const { t } = useTranslation('mock-data');
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancel.current?.focus();
  }, []);

  return (
    <div
      className="mock-data-confirm"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
      role="alertdialog"
      aria-labelledby="mock-data-confirm-text"
    >
      <p id="mock-data-confirm-text">{t('clearQuestion')}</p>
      <button className="mock-data-button mock-data-danger" onClick={onConfirm} type="button">
        {t('clearYes')}
      </button>
      <button className="mock-data-button" onClick={onCancel} ref={cancel} type="button">
        {t('clearCancel')}
      </button>
    </div>
  );
}
