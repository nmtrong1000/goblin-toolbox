/* `onChoose` is given while the next step is to open the list of operations. */
import { Scissors } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CodeViewer } from '@goblin/ui-kit/components/CodeViewer';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import type { SpecFormat } from '@goblin/tool-openapi-slicer-shared/schema';
import { ErrorText } from '#/components/ErrorText.tsx';
import { SliceFooter } from '#/components/SliceFooter.tsx';
import type { Slice } from '#/lib/buildSlice.ts';
import { languages } from '#/lib/languages.ts';

type SlicePaneProps = {
  slice: Slice;
  format: SpecFormat;
  beforeBytes: number;
  copied: boolean;
  onChoose: (() => void) | undefined;
  onFormat: (format: SpecFormat) => void;
  onCopy: (text: string) => void;
  onDownload: (text: string) => void;
};

export function SlicePane(props: SlicePaneProps) {
  const { slice, format, beforeBytes, copied, onChoose, onFormat, onCopy, onDownload } = props;
  const { t } = useTranslation('openapi-slicer');

  return (
    <section aria-label={t('sliceTitle')} className="openapi-slicer-pane">
      <header className="openapi-slicer-pane-header">
        <h2 className="openapi-slicer-pane-title">{t('sliceTitle')}</h2>
        {slice.status !== 'empty' && (
          <div className="openapi-slicer-format">
            <SegmentedControl<SpecFormat>
              choices={[
                { value: 'json', label: 'JSON' },
                { value: 'yaml', label: 'YAML' },
              ]}
              legend={t('formatLabel')}
              name="openapi-slicer-format"
              onChange={onFormat}
              value={format}
            />
          </div>
        )}
      </header>
      {slice.status === 'empty' && (
        <div className="openapi-slicer-empty">
          <Scissors aria-hidden="true" size={32} />
          <p className="openapi-slicer-empty-title">{t('emptyTitle')}</p>
          <p>{t('emptyHint')}</p>
          {onChoose && (
            <button className="openapi-slicer-button" onClick={onChoose} type="button">
              {t('tabs.operations')}
            </button>
          )}
        </div>
      )}
      {slice.status === 'error' && (
        <div className="openapi-slicer-empty">
          <p className="openapi-slicer-error" role="status">
            <ErrorText detail={slice.detail} />
          </p>
        </div>
      )}
      {slice.status === 'ready' && (
        <>
          <CodeViewer
            className="openapi-slicer-viewer"
            extensions={languages[format]}
            label={t('previewLabel', { format: format.toUpperCase() })}
            value={slice.text}
          />
          <SliceFooter
            afterBytes={slice.bytes}
            beforeBytes={beforeBytes}
            copied={copied}
            onCopy={() => onCopy(slice.text)}
            onDownload={() => onDownload(slice.text)}
          />
        </>
      )}
    </section>
  );
}
