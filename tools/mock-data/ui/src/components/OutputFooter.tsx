import { Check, Copy, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type OutputFooterProps = {
  rows: number;
  bytes: number;
  copied: boolean;
  onCopy: () => void;
  onDownload: () => void;
};

export function OutputFooter({ rows, bytes, copied, onCopy, onDownload }: OutputFooterProps) {
  const { t, i18n } = useTranslation('mock-data');
  const rowCount = new Intl.NumberFormat(i18n.language).format(rows);
  const [value, unit, digits] =
    bytes < 1024
      ? [bytes, 'byte', 0]
      : bytes < 1024 * 1024
        ? [bytes / 1024, 'kilobyte', 1]
        : [bytes / 1024 / 1024, 'megabyte', 2];
  const size = new Intl.NumberFormat(i18n.language, {
    style: 'unit',
    unit,
    maximumFractionDigits: digits,
  }).format(value);

  return (
    <footer className="mock-data-output-footer">
      <span className="mock-data-summary">{t('summary', { rows: rowCount, size })}</span>
      <button className="mock-data-button" onClick={onCopy} type="button">
        {copied ? <Check aria-hidden="true" size={18} /> : <Copy aria-hidden="true" size={18} />}
        <span aria-live="polite">{copied ? t('copied') : t('copy')}</span>
      </button>
      <button className="button-primary mock-data-download" onClick={onDownload} type="button">
        <Download aria-hidden="true" size={18} />
        {t('download')}
      </button>
    </footer>
  );
}
