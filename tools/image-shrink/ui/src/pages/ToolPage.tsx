import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { maxImageBytes } from '@goblin/tool-image-shrink-shared/options';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { OriginalPane } from '#/components/OriginalPane.tsx';
import { ResultPane } from '#/components/ResultPane.tsx';
import { SettingsDrawer } from '#/components/SettingsDrawer.tsx';
import { Toolbar } from '#/components/Toolbar.tsx';
import { useShrink } from '#/hooks/useShrink.ts';
import { resultName } from '#/lib/resultName.ts';
import { defaultForm, formatNames } from '#/lib/shrinkForm.ts';

export function ToolPage() {
  const { t, i18n } = useTranslation('image-shrink');
  const [form, setForm] = useState(defaultForm);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const { toast, show, dismiss } = useToast();
  const limit = new Intl.NumberFormat(i18n.language).format(maxImageBytes);
  const shrink = useShrink(form, {
    onRefused: (reason) => show(t('refusedTitle'), t(`refused.${reason}`, { limit })),
    onFailed: (code) =>
      show(t('failedTitle'), t([`errors.${code}`, 'errors.INTERNAL_ERROR'], { limit })),
  });
  const file = shrink.source?.file;
  const formatName = form.format === 'keep' ? t('keep') : formatNames[form.format];
  const quality = shrink.pngResult ? '' : ` · ${form.quality}`;

  function openFile(next: File) {
    dismiss();
    void shrink.pick(next);
  }

  return (
    <section aria-label={t('title')} className="image-shrink-tool">
      <Toolbar
        canClear={file !== undefined}
        onClear={() => {
          dismiss();
          shrink.clear();
        }}
        onFile={openFile}
        onToggleSettings={() => setSettingsOpen(!settingsOpen)}
        invalid={shrink.invalid.size > 0}
        settingsButton={settingsButton}
        settingsOpen={settingsOpen}
        summary={`${form.maxEdge} px · ${formatName}${quality}`}
      />
      <div className="image-shrink-workspace">
        {settingsOpen && (
          <SettingsDrawer
            form={form}
            invalid={shrink.invalid}
            onChange={(next) => {
              dismiss();
              setForm(next);
            }}
            onClose={() => {
              setSettingsOpen(false);
              settingsButton.current?.focus();
            }}
            onNumberDone={shrink.sendNow}
            qualityDisabled={shrink.pngResult}
          />
        )}
        <OriginalPane file={file} onFile={openFile} />
        <ResultPane
          busy={shrink.busy}
          sending={shrink.sending}
          failed={shrink.failed}
          file={file}
          fresh={shrink.fresh}
          onDownload={(result) => {
            if (file) saveFile(result, resultName(file.name, result.type));
          }}
          onRetry={() => {
            dismiss();
            shrink.retry();
          }}
          result={shrink.result}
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
