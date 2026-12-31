import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-screenshot-shared/request';
import { TextField } from '#/components/TextField.tsx';

const size = ['width', 'height', 'scale'] as const;

export function SizeFields() {
  const { t } = useTranslation('screenshot');

  return (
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
  );
}
