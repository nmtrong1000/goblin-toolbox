/*
 * Always there with the same height, so a message or a result never moves the content above it.
 */
import { Download, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Shot } from '#/hooks/useCapture.ts';
import { busyMessage, errorKey, formatBytes, sizeOfParts } from '#/lib/result.ts';
import { saveShot } from '#/lib/saveShot.ts';
import type { Screen } from '#/lib/screen.ts';

type ResultFooterProps = {
  busy: boolean;
  error?: string;
  shot?: Shot;
  screen: Screen;
  onStop: () => void;
};

export function ResultFooter({ busy, error, shot, screen, onStop }: ResultFooterProps) {
  const { t, i18n } = useTranslation('screenshot');
  const finished = busy ? undefined : shot;
  const { width, height, bytes } = sizeOfParts(finished?.parts ?? []);
  const count = finished?.parts.length ?? 0;

  return (
    <footer className="screenshot-footer">
      <div className="screenshot-messages">
        <p className="screenshot-status" role="status">
          {busy && <span className="common-sr-only">{t(...busyMessage(shot))}</span>}
          {finished && (
            <>
              <span className="common-sr-only">{t('captured')}</span>
              {`${width} × ${height} px · ${formatBytes(bytes, i18n.language)}`}
              {count > 1 && ` · ${t('partCount', { parts: count })}`}
              {finished.percent < 100 && (
                <span className="screenshot-alert screenshot-note">
                  {t('partial', { percent: finished.percent })}
                </span>
              )}
              {!finished.ready && (
                <span className="screenshot-alert screenshot-note">{t('notComplete')}</span>
              )}
            </>
          )}
        </p>
        {error && !busy && (
          <p className="screenshot-status screenshot-alert" role="alert">
            {t(errorKey(error))}
          </p>
        )}
        {!finished && (busy || !error) && (
          <p className="screenshot-status">{`${screen.width} × ${screen.height} px`}</p>
        )}
      </div>
      {busy && shot && (
        <button className="screenshot-stop" onClick={onStop} type="button">
          <Square aria-hidden="true" size={16} />
          {t('stop')}
        </button>
      )}
      {finished && (
        <button
          className="button-primary screenshot-download"
          onClick={() => void saveShot(finished)}
          type="button"
        >
          <Download aria-hidden="true" size={18} />
          {count > 1 ? t('downloadZip') : t('download')}
        </button>
      )}
    </footer>
  );
}
