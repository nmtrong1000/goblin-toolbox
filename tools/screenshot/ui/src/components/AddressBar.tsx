import { Camera, LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-screenshot-shared/request';
import { TextField } from '#/components/TextField.tsx';

export function AddressBar({ busy }: { busy: boolean }) {
  const { t } = useTranslation('screenshot');

  return (
    <div className="screenshot-address">
      <span aria-hidden="true" className="screenshot-dots">
        <i />
        <i />
        <i />
      </span>
      <TextField
        input={{
          autoCapitalize: 'none',
          autoComplete: 'url',
          inputMode: 'url',
          maxLength: limits.urlLength,
          placeholder: 'https://example.com',
          spellCheck: false,
        }}
        label={t('url')}
        name="url"
      />
      <button aria-busy={busy} className="button-primary screenshot-capture" type="submit">
        {busy ? (
          <LoaderCircle aria-hidden="true" className="screenshot-spin" size={16} />
        ) : (
          <Camera aria-hidden="true" size={16} />
        )}
        <span className="screenshot-capture-text">{busy ? t('capturing') : t('capture')}</span>
      </button>
    </div>
  );
}
