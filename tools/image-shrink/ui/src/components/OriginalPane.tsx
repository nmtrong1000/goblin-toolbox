/* Without an image the drop area takes the file; with one the whole pane does. */
import { useTranslation } from 'react-i18next';
import { maxImageBytes } from '@goblin/tool-image-shrink-shared/options';
import { DropOverlay } from '@goblin/ui-kit/components/DropOverlay';
import { FileDropZone } from '@goblin/ui-kit/components/FileDropZone';
import { useFileDrop } from '@goblin/ui-kit/hooks/useFileDrop';
import { ImageFacts } from '#/components/ImageFacts.tsx';
import { ImageView } from '#/components/ImageView.tsx';
import { useImageSize } from '#/hooks/useImageSize.ts';
import { acceptedTypes } from '#/lib/fileCheck.ts';

type OriginalPaneProps = {
  file: File | undefined;
  onFile: (file: File) => void;
};

export function OriginalPane({ file, onFile }: OriginalPaneProps) {
  const { t, i18n } = useTranslation('image-shrink');
  const { dragging, dropProps } = useFileDrop(onFile);
  const { measured, onSize } = useImageSize(file);
  const limit = new Intl.NumberFormat(i18n.language).format(maxImageBytes / 1e6);

  return (
    <section
      {...(file && dropProps)}
      aria-label={t('original')}
      className="image-shrink-pane"
      data-pane="original"
    >
      <header className="image-shrink-pane-header">
        <h2 className="image-shrink-pane-title">{t('original')}</h2>
        {file && <span className="image-shrink-name">{file.name}</span>}
      </header>
      <div aria-label={t('original')} className="image-shrink-scroll" role="group" tabIndex={0}>
        {file ? (
          <ImageView alt={t('originalAlt', { name: file.name })} blob={file} onSize={onSize} />
        ) : (
          <FileDropZone
            accept={acceptedTypes}
            hint={t('dropHint', { limit })}
            onFile={onFile}
            title={t('dropTitle')}
          />
        )}
      </div>
      <footer className="image-shrink-footer">
        {file && measured && <ImageFacts image={measured} />}
      </footer>
      {file && dragging && <DropOverlay hint={t('dropHint', { limit })} title={t('dropAnother')} />}
    </section>
  );
}
