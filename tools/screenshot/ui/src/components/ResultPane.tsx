import { useTranslation } from 'react-i18next';
import { DeviceFrame } from '#/components/DeviceFrame.tsx';
import { PagePreview } from '#/components/PagePreview.tsx';
import { ResultFooter } from '#/components/ResultFooter.tsx';
import { ShotImage } from '#/components/ShotImage.tsx';
import type { Shot } from '#/hooks/useCapture.ts';
import { useFormContext } from '#/hooks/useFormContext.ts';
import { screenOf } from '#/lib/screen.ts';

type ResultPaneProps = { busy: boolean; shot?: Shot; error?: string; onStop: () => void };

export function ResultPane({ busy, shot, error, onStop }: ResultPaneProps) {
  const { t } = useTranslation('screenshot');
  const { form, deviceList } = useFormContext();
  const screen = screenOf(form.values, deviceList.devices);
  const finished = busy ? undefined : shot;

  return (
    <section aria-label={t('result')} className="screenshot-result">
      <div className="screenshot-stage">
        {finished ? (
          <ShotImage key={finished.parts[0]?.src} shot={finished} />
        ) : (
          <DeviceFrame screen={screen}>
            <PagePreview busy={busy} screen={screen} shot={shot} values={form.values} />
          </DeviceFrame>
        )}
      </div>
      <ResultFooter busy={busy} error={error} onStop={onStop} screen={screen} shot={shot} />
    </section>
  );
}
