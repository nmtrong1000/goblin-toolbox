import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { formats, limits } from '@goblin/tool-screenshot-shared/request';
import { TextField } from '#/components/TextField.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

const names = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' };

export function FormatFields() {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();
  const { format, quality } = form.values;

  return (
    <>
      <SegmentedControl
        choices={formats.map((value) => ({ value, label: names[value] }))}
        legend={t('format')}
        name="screenshot-format"
        onChange={(value) => form.set('format', value)}
        value={format}
      />
      {format !== 'png' && (
        <div className="screenshot-field">
          <label className="common-field-label" htmlFor="screenshot-quality">
            {t('quality')}: {quality}
          </label>
          <input
            {...limits.quality}
            className="screenshot-range"
            id="screenshot-quality"
            onChange={(event) => form.set('quality', event.target.value)}
            type="range"
            value={quality}
          />
        </div>
      )}
      <TextField
        input={{ type: 'number', ...limits.delay, step: 1, placeholder: '0' }}
        label={t('delay')}
        name="delay"
      />
    </>
  );
}
