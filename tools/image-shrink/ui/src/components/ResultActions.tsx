import { Download, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type ResultActionsProps = {
  status: string;
  hasFile: boolean;
  canShrink: boolean;
  canDownload: boolean;
  onShrink: () => void;
  onDownload: () => void;
};

export function ResultActions({
  status,
  hasFile,
  canShrink,
  canDownload,
  onShrink,
  onDownload,
}: ResultActionsProps) {
  const { t } = useTranslation('image-shrink');

  return (
    <div className="image-shrink-actions">
      <p aria-live="polite" className="image-shrink-status">
        {status}
      </p>
      {hasFile && (
        <>
          <button
            className="image-shrink-button"
            disabled={!canShrink}
            onClick={onShrink}
            type="button"
          >
            <RefreshCw aria-hidden="true" size={16} />
            {t('shrinkAgain')}
          </button>
          <button
            className="button-primary image-shrink-download"
            disabled={!canDownload}
            onClick={onDownload}
            type="button"
          >
            <Download aria-hidden="true" size={16} />
            {t('download')}
          </button>
        </>
      )}
    </div>
  );
}
