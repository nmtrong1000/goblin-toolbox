import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { NumberOption } from '#/components/NumberOption.tsx';
import type { ShrinkForm } from '#/lib/shrinkForm.ts';

type OptionsBarProps = {
  form: ShrinkForm;
  invalid: ReadonlySet<PropertyKey | undefined>;
  qualityDisabled: boolean;
  onChange: (form: ShrinkForm) => void;
};

export function OptionsBar({ form, invalid, qualityDisabled, onChange }: OptionsBarProps) {
  const { t } = useTranslation('image-shrink');

  return (
    <div className="image-shrink-options">
      <NumberOption
        invalid={invalid.has('maxEdge')}
        label={t('maxEdge')}
        max={4096}
        min={64}
        onChange={(maxEdge) => onChange({ ...form, maxEdge })}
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
        value={form.quality}
      />
    </div>
  );
}
