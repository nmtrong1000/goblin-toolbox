import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { maxImageBytes } from '@goblin/tool-image-shrink-shared/options';
import { FileDropZone } from '@goblin/ui-kit/components/FileDropZone';
import { Toast } from '@goblin/ui-kit/components/Toast';
import { useToast } from '@goblin/ui-kit/hooks/useToast';
import { saveFile } from '@goblin/ui-kit/lib/saveFile';
import { Comparison } from '#/components/Comparison.tsx';
import { OptionsBar } from '#/components/OptionsBar.tsx';
import { ResultActions } from '#/components/ResultActions.tsx';
import { useShrink } from '#/hooks/useShrink.ts';
import { resultName } from '#/lib/resultName.ts';
import { defaultForm, parseForm } from '#/lib/shrinkForm.ts';

export function ToolPage() {
  const { t, i18n } = useTranslation('image-shrink');
  const [form, setForm] = useState(defaultForm);
  const { toast, show, dismiss } = useToast();
  const limit = new Intl.NumberFormat(i18n.language).format(maxImageBytes);
  const { source, result, busy, pick, run } = useShrink({
    onRefused: (reason) => show(t('refusedTitle'), t(`refused.${reason}`, { limit })),
    onFailed: (code) =>
      show(t('failedTitle'), t([`errors.${code}`, 'errors.INTERNAL_ERROR'], { limit })),
  });
  const { options, invalid, pngResult } = parseForm(form, source?.type);
  const shown = result && options ? result.options : undefined;
  const fresh = JSON.stringify(shown) === JSON.stringify(options);
  const status = busy ? 'shrinking' : shown ? (fresh ? 'ready' : 'outdated') : undefined;

  return (
    <section aria-label={t('title')} className="image-shrink-tool">
      <p className="image-shrink-privacy">{t('privacy', { limit })}</p>
      <FileDropZone
        accept="image/png,image/jpeg,image/webp"
        compact={source !== undefined}
        hint={t('dropHint')}
        onFile={(file) => {
          dismiss();
          void pick(file, form);
        }}
        title={t(source ? 'dropAnother' : 'dropTitle')}
      />
      <OptionsBar form={form} invalid={invalid} onChange={setForm} qualityDisabled={pngResult} />
      <ResultActions
        canDownload={result !== undefined}
        canShrink={options !== undefined}
        hasFile={source !== undefined}
        onDownload={() => {
          if (source && result) {
            saveFile(result.blob, resultName(source.file.name, result.blob.type));
          }
        }}
        onShrink={() => {
          dismiss();
          if (source && options) void run(source, options);
        }}
        status={status ? t(status) : ''}
      />
      {source && <Comparison busy={busy} result={result} source={source} />}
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
