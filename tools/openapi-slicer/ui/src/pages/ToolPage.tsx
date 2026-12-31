/*
 * The editor also reports a text that was put into it from here; `editText` ignores it, because that
 * is not an edit.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useCopyToClipboard } from '@goblin/ui-kit/hooks/useCopyToClipboard';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { limits } from '@goblin/tool-openapi-slicer-shared/limits';
import { errorValues } from '@goblin/tool-openapi-slicer-shared/errorMessages';
import { SlicePane } from '#/components/SlicePane.tsx';
import { SpecPane } from '#/components/SpecPane.tsx';
import { tabId, type SpecView } from '#/components/SpecTabs.tsx';
import { Toolbar } from '#/components/Toolbar.tsx';
import { useSlice } from '#/hooks/useSlice.ts';
import { useSpec } from '#/hooks/useSpec.ts';
import { lineOffset } from '#/lib/lineOffset.ts';
import { tooLong } from '#/lib/readSpec.ts';

export function ToolPage() {
  const { t, i18n } = useTranslation('openapi-slicer');
  const { text, spec, setText } = useSpec();
  const { selected, slice, format, toggle, setFormat, clearSelection, reset } = useSlice(spec);
  const { toast, show, dismiss } = useToast();
  const { copied, copy } = useCopyToClipboard();
  const [target, setTarget] = useState<{ offset: number }>();
  const [chosenView, setView] = useState<SpecView>('editor');
  const view = spec.status === 'ready' ? chosenView : 'editor';

  function editText(next: string) {
    if (next === text) return;
    setView('editor');
    changeText(next);
  }

  function changeText(next: string) {
    setText(next);
    if (!next) reset();
  }

  async function openFile(file: File) {
    dismiss();
    if (file.size > limits.specLength * 3) {
      const values = errorValues(tooLong, i18n.language);
      show(t('errorTitle.TOO_LONG'), t('errorHint.TOO_LONG', values));
      return;
    }
    try {
      changeText(await file.text());
      setView('operations');
    } catch {
      show(t('openFailedTitle'), t('openFailed'));
    }
  }

  async function copySlice(value: string) {
    if (!(await copy(value))) show(t('copyFailedTitle'), t('copyFailed'));
  }

  function download(value: string) {
    saveFile(new Blob([value], { type: `application/${format}` }), `openapi-slice.${format}`);
  }

  return (
    <section aria-label={t('title')} className="openapi-slicer-tool">
      <Toolbar
        canClear={text !== ''}
        onClear={() => {
          changeText('');
          setView('editor');
          setTarget({ offset: 0 });
        }}
        onFile={(file) => void openFile(file)}
      />
      <div className="openapi-slicer-workspace">
        <SpecPane
          onClearSelection={clearSelection}
          onFile={(file) => void openFile(file)}
          onGoToLine={(line) => setTarget({ offset: lineOffset(text, line) })}
          onText={editText}
          onToggle={toggle}
          selected={selected}
          spec={spec}
          target={target}
          text={text}
          view={view}
          onView={setView}
        />
        <SlicePane
          beforeBytes={spec.status === 'ready' ? spec.bytes : 0}
          copied={copied}
          format={format}
          onChoose={
            spec.status === 'ready' && view === 'editor'
              ? () => {
                  setView('operations');
                  document.getElementById(tabId('operations'))?.focus();
                }
              : undefined
          }
          onCopy={(value) => void copySlice(value)}
          onDownload={download}
          onFormat={setFormat}
          slice={slice}
        />
      </div>
      {toast && (
        <Toast
          dismissLabel={t('dismiss')}
          key={toast.id}
          message={toast.message}
          onDismiss={dismiss}
          title={toast.title}
        />
      )}
    </section>
  );
}
