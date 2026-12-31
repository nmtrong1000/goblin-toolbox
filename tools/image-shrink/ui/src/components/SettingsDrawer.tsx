import { SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Drawer } from '@goblin/ui-kit/components/Drawer';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { NumberOption } from '#/components/NumberOption.tsx';
import type { ShrinkForm } from '#/lib/shrinkForm.ts';

export const settingsId = 'image-shrink-settings';

type SettingsDrawerProps = {
  form: ShrinkForm;
  invalid: ReadonlySet<PropertyKey | undefined>;
  qualityDisabled: boolean;
  onChange: (form: ShrinkForm) => void;
  onNumberDone: () => void;
  onClose: () => void;
};

export function SettingsDrawer({
  form,
  invalid,
  qualityDisabled,
  onChange,
  onNumberDone,
  onClose,
}: SettingsDrawerProps) {
  const { t } = useTranslation('image-shrink');

  return (
    <Drawer
      closeLabel={t('closeSettings')}
      icon={<SlidersHorizontal aria-hidden="true" className="common-accent-icon" size={18} />}
      id={settingsId}
      onClose={onClose}
      title={t('settings')}
    >
      <div className="image-shrink-options">
        <NumberOption
          invalid={invalid.has('maxEdge')}
          label={t('maxEdge')}
          max={4096}
          min={64}
          onChange={(maxEdge) => onChange({ ...form, maxEdge })}
          onDone={onNumberDone}
          value={form.maxEdge}
        />
        <SegmentedControl
          choices={[
            { value: 'keep', label: t('keep') },
            { value: 'jpeg', label: 'JPEG' },
            { value: 'webp', label: 'WebP' },
            { value: 'png', label: 'PNG' },
          ]}
          legend={t('format')}
          name="image-shrink-format"
          onChange={(format) => onChange({ ...form, format })}
          value={form.format}
        />
        <NumberOption
          disabled={qualityDisabled}
          invalid={invalid.has('quality')}
          label={t('quality')}
          max={100}
          min={1}
          onChange={(quality) => onChange({ ...form, quality })}
          onDone={onNumberDone}
          value={form.quality}
        />
      </div>
    </Drawer>
  );
}
