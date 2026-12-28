import { useTranslation } from 'react-i18next';
import { CaptureForm } from '#/components/CaptureForm.tsx';
import { ResultPane } from '#/components/ResultPane.tsx';
import { useCapture } from '#/hooks/useCapture.ts';
import { useDevices } from '#/hooks/useDevices.ts';
import { FormContext } from '#/hooks/useFormContext.ts';
import { useScreenshotForm } from '#/hooks/useScreenshotForm.ts';
import { buildRequest } from '#/lib/buildRequest.ts';

export function ToolPage() {
  const { t } = useTranslation('screenshot');
  const form = useScreenshotForm();
  const deviceList = useDevices(form.values.device === 'other');
  const { busy, shot, error, capture } = useCapture();

  return (
    <section aria-label={t('title')} className="screenshot-tool">
      <FormContext.Provider value={{ form, deviceList }}>
        <CaptureForm busy={busy} onCapture={() => void capture(buildRequest(form.values))} />
      </FormContext.Provider>
      <ResultPane busy={busy} error={error} shot={shot} />
    </section>
  );
}
