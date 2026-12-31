/*
 * The number of parts is known after the first one, so until then the bar only moves. The footer has
 * the same message for screen readers.
 */
import { useTranslation } from 'react-i18next';
import { busyMessage } from '#/lib/result.ts';
import type { Shot } from '#/hooks/useCapture.ts';

export function CaptureProgress({ shot }: { shot?: Shot }) {
  const { t } = useTranslation('screenshot');

  return (
    <div className="screenshot-progress">
      <p aria-hidden="true">{t(...busyMessage(shot))}</p>
      <div
        aria-label={t('progress')}
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={shot?.percent}
        className="screenshot-progress-track"
        role="progressbar"
      >
        <span
          className="screenshot-progress-bar"
          data-moving={!shot}
          style={shot && { width: `${shot.percent}%` }}
        />
      </div>
    </div>
  );
}
