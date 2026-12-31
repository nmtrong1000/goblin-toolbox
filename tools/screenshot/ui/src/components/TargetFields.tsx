import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-screenshot-shared/request';
import { TextField } from '#/components/TextField.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

const area = ['x', 'y', 'clipWidth', 'clipHeight'] as const;

export function TargetFields() {
  const { t } = useTranslation('screenshot');
  const { target } = useFormContext().form.values;

  if (target === 'section') {
    return (
      <TextField
        input={{ maxLength: limits.selectorLength, placeholder: '#pricing', spellCheck: false }}
        label={t('selector')}
        name="selector"
      />
    );
  }
  if (target === 'area') {
    return (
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
    );
  }
  return null;
}
