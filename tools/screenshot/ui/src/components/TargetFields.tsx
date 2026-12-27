import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@goblin/ui-kit/components/SegmentedControl';
import { limits } from '@goblin/tool-screenshot-shared/request';
import { TextField } from '#/components/TextField.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

const targets = ['screen', 'fullPage', 'section', 'area'] as const;
const area = ['x', 'y', 'clipWidth', 'clipHeight'] as const;

export function TargetFields() {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();

  return (
    <>
      <SegmentedControl
        choices={targets.map((value) => ({ value, label: t(`target.${value}`) }))}
        legend={t('target')}
        name="screenshot-target"
        onChange={(value) => form.set('target', value)}
        value={form.values.target}
      />
      {form.values.target === 'section' && (
        <TextField
          input={{ maxLength: limits.selectorLength, placeholder: '#pricing', spellCheck: false }}
          label={t('selector')}
          name="selector"
        />
      )}
      {form.values.target === 'area' && (
        <div aria-label={t('target.area')} className="screenshot-row screenshot-area" role="group">
          {area.map((name) => (
            <TextField
              input={{ type: 'number', min: name === 'x' || name === 'y' ? 0 : 1 }}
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
