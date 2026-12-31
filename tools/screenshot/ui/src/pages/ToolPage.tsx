import { useTranslation } from 'react-i18next';
import { CaptureForm } from '#/components/CaptureForm.tsx';
import { ResultPane } from '#/components/ResultPane.tsx';
import { useCapture } from '#/hooks/useCapture.ts';
import { useDevices } from '#/hooks/useDevices.ts';
import { FormContext } from '#/hooks/useFormContext.ts';
import { useScreenshotForm } from '#/hooks/useScreenshotForm.ts';
import { buildRequest } from '#/lib/buildRequest.ts';
import { screenOf } from '#/lib/screen.ts';

export function ToolPage() {
  const { t } = useTranslation('screenshot');
  const form = useScreenshotForm();
  const deviceList = useDevices();
  const { busy, shot, error, capture, stop } = useCapture();

  function handleCapture() {
    const { target } = form.values;
    void capture(buildRequest(form.values), {
      screen: screenOf(form.values, deviceList.devices),
      fromPageStart: target === 'screen' || target === 'fullPage',
    });
  }

  return (
    <section aria-label={t('title')} className="screenshot-tool">
      <FormContext.Provider value={{ form, deviceList }}>
        <CaptureForm busy={busy} onCapture={handleCapture}>
          <ResultPane busy={busy} error={error} onStop={stop} shot={shot} />
        </CaptureForm>
      </FormContext.Provider>
    </section>
  );
}
