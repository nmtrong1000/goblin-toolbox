/*
 * A phone image has 3 image pixels for one screen pixel, so it is shown at its size on the phone.
 * The parts of a long page follow each other without a gap. The custom area is drawn on an image that
 * starts at the top left corner of the page.
 */
import { useTranslation } from 'react-i18next';
import { AreaBox } from '#/components/AreaBox.tsx';
import { DeviceFrame } from '#/components/DeviceFrame.tsx';
import type { Shot } from '#/hooks/useCapture.ts';
import { useFormContext } from '#/hooks/useFormContext.ts';
import { sizeOfParts } from '#/lib/result.ts';
import { screenOf } from '#/lib/screen.ts';

export function ShotImage({ shot }: { shot: Shot }) {
  const { t } = useTranslation('screenshot');
  const { form, deviceList } = useFormContext();
  const { screen, fromPageStart, parts } = shot;
  const { width, height } = sizeOfParts(parts);
  const isSameWidth = screenOf(form.values, deviceList.devices).width === screen.width;
  const showsArea = form.values.target === 'area' && fromPageStart && isSameWidth;

  return (
    <DeviceFrame screen={screen}>
      <div aria-label={t('imageArea')} className="screenshot-viewport" role="group" tabIndex={0}>
        <div className="screenshot-sheet">
          {parts.map((part, index) => (
            <img
              alt={index === 0 ? t('imageAlt') : ''}
              className="screenshot-image"
              height={Math.round(part.height / screen.scale)}
              key={part.src}
              src={part.src}
              width={Math.round(part.width / screen.scale)}
            />
          ))}
          {showsArea && (
            <svg
              aria-hidden="true"
              className="screenshot-overlay"
              viewBox={`0 0 ${width / screen.scale} ${height / screen.scale}`}
            >
              <AreaBox values={form.values} />
            </svg>
          )}
        </div>
      </div>
    </DeviceFrame>
  );
}
