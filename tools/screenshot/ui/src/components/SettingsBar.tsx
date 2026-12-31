/* A field with a mistake keeps the options open, so its message is never hidden. */
import { useState } from 'react';
import { Monitor, Ruler, Settings2, Smartphone, Tablet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { formats } from '@goblin/tool-screenshot-shared/request';
import { DevicePicker } from '#/components/DevicePicker.tsx';
import { MoreOptions } from '#/components/MoreOptions.tsx';
import { SizeFields } from '#/components/SizeFields.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

const devices = [
  ['desktop', Monitor],
  ['tablet', Tablet],
  ['mobile', Smartphone],
  ['custom', Ruler],
] as const;
const formatNames = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP' };
const panelId = 'screenshot-more-options';

export function SettingsBar() {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();
  const [open, setOpen] = useState(false);
  const { device, format } = form.values;
  const isOpen = open || form.shows('delay') || form.shows('quality');

  return (
    <div className="screenshot-settings">
      <div className="screenshot-bar">
        <SegmentedControl<string>
          choices={devices.map(([value, Icon]) => ({
            value,
            label: t(`device.${value}`),
            icon: <Icon aria-hidden="true" size={16} />,
          }))}
          legend={t('device')}
          name="screenshot-device"
          onChange={(value) => form.set('device', value)}
          value={device}
        />
        <DevicePicker isActive={!devices.some(([value]) => value === device)} />
        <span className="screenshot-spacer" />
        <SegmentedControl
          choices={formats.map((value) => ({ value, label: formatNames[value] }))}
          legend={t('format')}
          name="screenshot-format"
          onChange={(value) => form.set('format', value)}
          value={format}
        />
        <button
          aria-controls={isOpen ? panelId : undefined}
          aria-expanded={isOpen}
          aria-label={t('moreOptions')}
          className="screenshot-gear"
          onClick={() => setOpen(!isOpen)}
          title={t('moreOptions')}
          type="button"
        >
          <Settings2 aria-hidden="true" size={18} />
        </button>
      </div>
      {device === 'custom' && <SizeFields />}
      {isOpen && <MoreOptions id={panelId} />}
    </div>
  );
}
