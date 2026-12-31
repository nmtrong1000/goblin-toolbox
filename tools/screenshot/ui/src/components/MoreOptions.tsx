import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-screenshot-shared/request';
import { TextField } from '#/components/TextField.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

export function MoreOptions({ id }: { id: string }) {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();

  return (
    <div aria-label={t('moreOptions')} className="screenshot-row" id={id} role="group">
      <TextField
        input={{ type: 'number', ...limits.delay, step: 1, placeholder: '0' }}
        label={t('delay')}
        name="delay"
      />
      <TextField
        input={{
          type: 'number',
          ...limits.quality,
          step: 1,
          disabled: form.values.format === 'png',
        }}
        label={t('quality')}
        name="quality"
      />
    </div>
  );
}
