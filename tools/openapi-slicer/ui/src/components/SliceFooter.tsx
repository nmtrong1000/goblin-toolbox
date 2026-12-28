import { Check, Copy, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type SliceFooterProps = {
  beforeBytes: number;
  afterBytes: number;
  copied: boolean;
  onCopy: () => void;
  onDownload: () => void;
};

export function SliceFooter(props: SliceFooterProps) {
  const { beforeBytes, afterBytes, copied, onCopy, onDownload } = props;
  const { t, i18n } = useTranslation('openapi-slicer');
  const bytes = new Intl.NumberFormat(i18n.language);

  return (
    <footer className="openapi-slicer-footer">
      <span className="openapi-slicer-summary" role="status">
        {t('sizes', { before: bytes.format(beforeBytes), after: bytes.format(afterBytes) })}
      </span>
      <button className="openapi-slicer-button" onClick={onCopy} type="button">
        {copied ? <Check aria-hidden="true" size={18} /> : <Copy aria-hidden="true" size={18} />}
        <span aria-live="polite">{copied ? t('copied') : t('copy')}</span>
      </button>
      <button className="button-primary openapi-slicer-download" onClick={onDownload} type="button">
        <Download aria-hidden="true" size={18} />
        {t('download')}
      </button>
    </footer>
  );
}
