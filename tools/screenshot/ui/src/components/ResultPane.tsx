import { useTranslation } from 'react-i18next';
import { ShotView } from '#/components/ShotView.tsx';
import type { Shot } from '#/hooks/useCapture.ts';
import { errorKey } from '#/lib/result.ts';

type ResultPaneProps = { busy: boolean; shot?: Shot; error?: string };

export function ResultPane({ busy, shot, error }: ResultPaneProps) {
  const { t } = useTranslation('screenshot');

  return (
    <section aria-label={t('result')} className="screenshot-pane screenshot-result">
      <p className="screenshot-status" role="status">
        {busy ? t('captureBusy') : shot ? t('captured') : ''}
        {!busy && shot && !shot.ready && (
          <span className="screenshot-note">{t('notComplete')}</span>
        )}
      </p>
      {error && !busy && (
        <p className="screenshot-error" role="alert">
          {t(errorKey(error))}
        </p>
      )}
      {shot ? (
        <ShotView key={shot.src} shot={shot} />
      ) : (
        !busy && !error && <p className="screenshot-empty">{t('empty')}</p>
      )}
    </section>
  );
}
