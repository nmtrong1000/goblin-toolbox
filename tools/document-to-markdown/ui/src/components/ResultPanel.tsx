import { Check, Copy, Download, Eraser } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EditorView } from '@codemirror/view';
import { CodeViewer } from '@goblin/ui-kit/components/CodeViewer';

type ResultPanelProps = {
  fileName: string;
  markdown: string;
  copied: boolean;
  onClear: () => void;
  onCopy: () => void;
  onDownload: () => void;
};

const extensions = [EditorView.lineWrapping];

export function ResultPanel(props: ResultPanelProps) {
  const { fileName, markdown, copied, onClear, onCopy, onDownload } = props;
  const { t } = useTranslation('document-to-markdown');

  return (
    <section aria-label={t('resultTitle')} className="document-to-markdown-result">
      <header className="document-to-markdown-result-header">
        <h2 className="document-to-markdown-file-name">{fileName}</h2>
        <button className="document-to-markdown-secondary" onClick={onClear} type="button">
          <Eraser aria-hidden="true" size={18} />
          {t('clear')}
        </button>
        <button className="document-to-markdown-secondary" onClick={onCopy} type="button">
          {copied ? <Check aria-hidden="true" size={18} /> : <Copy aria-hidden="true" size={18} />}
          <span aria-live="polite">{copied ? t('copied') : t('copy')}</span>
        </button>
        <button
          className="button-primary document-to-markdown-download"
          onClick={onDownload}
          type="button"
        >
          <Download aria-hidden="true" size={18} />
          {t('download')}
        </button>
      </header>
      <CodeViewer
        className="document-to-markdown-viewer"
        extensions={extensions}
        label={t('previewLabel', { name: fileName })}
        value={markdown}
      />
    </section>
  );
}
