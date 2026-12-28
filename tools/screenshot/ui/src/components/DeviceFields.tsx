import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { DeviceSelect } from '#/components/DeviceSelect.tsx';
import { TextField } from '#/components/TextField.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';
import { limits } from '@goblin/tool-screenshot-shared/request';

const devices = ['desktop', 'tablet', 'mobile', 'other', 'custom'] as const;
const size = ['width', 'height', 'scale'] as const;

export function DeviceFields() {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();

  return (
    <>
      <SegmentedControl
        choices={devices.map((value) => ({ value, label: t(`device.${value}`) }))}
        legend={t('device')}
        name="screenshot-device"
        onChange={(value) => form.set('device', value)}
        value={form.values.device}
      />
      {form.values.device === 'other' && <DeviceSelect />}
      {form.values.device === 'custom' && (
        <div aria-label={t('device.custom')} className="screenshot-row" role="group">
          {size.map((name) => (
            <TextField
              input={{ type: 'number', ...limits[name], step: name === 'scale' ? 'any' : 1 }}
              key={name}
              label={t(name)}
              name={name}
            />
          ))}
        </div>
      )}
    </>
  );
}
