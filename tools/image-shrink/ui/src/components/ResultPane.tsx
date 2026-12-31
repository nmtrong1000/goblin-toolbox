/*
 * While a new result is on its way the last one stays, but it cannot be downloaded any more. `fresh`
 * means that the result fits the image and the options. `busy` means that a new one is due; it is
 * sent once the user stops typing.
 */
import { Download, LoaderCircle, Shrink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ImageFacts } from '#/components/ImageFacts.tsx';
import { ImageView } from '#/components/ImageView.tsx';
import { SizeChange } from '#/components/SizeChange.tsx';
import { useImageSize } from '#/hooks/useImageSize.ts';
import { useSlow } from '#/hooks/useSlow.ts';
import { compareSizes } from '#/lib/compareSizes.ts';

type ResultPaneProps = {
  file: File | undefined;
  result: Blob | undefined;
  fresh: boolean;
  busy: boolean;
  sending: boolean;
  failed: boolean;
  onRetry: () => void;
  onDownload: (result: Blob) => void;
};

export function ResultPane(props: ResultPaneProps) {
  const { file, result, fresh, busy, sending, failed, onRetry, onDownload } = props;
  const { t, i18n } = useTranslation('image-shrink');
  const { measured, onSize } = useImageSize(result);
  const slow = useSlow(sending);
  const change = file && result && compareSizes(file.size, result.size, i18n.language);
  const largerHint = result?.type === 'image/png' ? t('largerPng') : t('larger');
  const isInvalid = !fresh && !busy && !failed;
  const warning = isInvalid ? t('emptyOptions') : change?.kind === 'larger' && largerHint;

  return (
    <section aria-busy={sending} aria-label={t('result')} className="image-shrink-pane">
      <header className="image-shrink-pane-header">
        <h2 className="image-shrink-pane-title">{t('result')}</h2>
        {change && <SizeChange change={change} />}
      </header>
      <div aria-label={t('result')} className="image-shrink-scroll" role="group" tabIndex={0}>
        {file && result && (
          <ImageView alt={t('resultAlt', { name: file.name })} blob={result} onSize={onSize} />
        )}
        {!result && !busy && (
          <div className="image-shrink-empty">
            <Shrink aria-hidden="true" size={32} />
            <p className="image-shrink-empty-title">{t(failed ? 'failedTitle' : 'emptyTitle')}</p>
            {failed ? (
              <button className="image-shrink-button" onClick={onRetry} type="button">
                {t('retry')}
              </button>
            ) : (
              <p>{t(file ? 'emptyOptions' : 'emptyHint')}</p>
            )}
          </div>
        )}
      </div>
      <footer className="image-shrink-footer">
        <p className="common-sr-only" role="status">
          {slow && t('shrinking')}
          {fresh && t('ready')}
        </p>
        <div className="image-shrink-messages">
          {result && measured && <ImageFacts image={measured} />}
          {result && warning && <p className="image-shrink-warning">{warning}</p>}
        </div>
        {(result || slow) && (
          <button
            aria-busy={slow}
            className="button-primary image-shrink-download"
            disabled={!fresh}
            onClick={() => result && onDownload(result)}
            type="button"
          >
            {slow ? (
              <LoaderCircle aria-hidden="true" className="image-shrink-spin" size={18} />
            ) : (
              <Download aria-hidden="true" size={18} />
            )}
            {t(slow ? 'shrinking' : 'download')}
          </button>
        )}
      </footer>
    </section>
  );
}
