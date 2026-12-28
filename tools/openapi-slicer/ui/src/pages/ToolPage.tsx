import { useTranslation } from 'react-i18next';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useCopyToClipboard } from '@goblin/ui-kit/hooks/useCopyToClipboard';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { limits } from '@goblin/tool-openapi-slicer-shared/limits';
import { SlicePane } from '#/components/SlicePane.tsx';
import { SpecPane } from '#/components/SpecPane.tsx';
import { useSlice } from '#/hooks/useSlice.ts';
import { useSpec } from '#/hooks/useSpec.ts';

export function ToolPage() {
  const { t, i18n } = useTranslation('openapi-slicer');
  const { text, spec, setText } = useSpec();
  const { selected, slice, format, toggle, setFormat, clearSelection, reset } = useSlice(spec);
  const { toast, show, dismiss } = useToast();
  const { copied, copy } = useCopyToClipboard();

  function changeText(next: string) {
    setText(next);
    if (!next) reset();
  }

  async function openFile(file: File) {
    dismiss();
    if (file.size > limits.specLength * 3) {
      const limit = new Intl.NumberFormat(i18n.language).format(limits.specLength);
      show(t('openFailedTitle'), t('errors.SPEC_TOO_LONG', { limit }));
      return;
    }
    try {
      changeText(await file.text());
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
      <SpecPane
        onClearSelection={clearSelection}
        onFile={(file) => void openFile(file)}
        onText={changeText}
        onToggle={toggle}
        selected={selected}
        spec={spec}
        text={text}
      />
      <SlicePane
        beforeBytes={spec.status === 'ready' ? spec.bytes : 0}
        copied={copied}
        format={format}
        onCopy={(value) => void copySlice(value)}
        onDownload={download}
        onFormat={setFormat}
        slice={slice}
      />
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
