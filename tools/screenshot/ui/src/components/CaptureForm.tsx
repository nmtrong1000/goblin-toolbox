import { type FormEvent } from 'react';
import { Camera, LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-screenshot-shared/request';
import { DeviceFields } from '#/components/DeviceFields.tsx';
import { FormatFields } from '#/components/FormatFields.tsx';
import { TargetFields } from '#/components/TargetFields.tsx';
import { TextField } from '#/components/TextField.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

type CaptureFormProps = { busy: boolean; onCapture: () => void };

export function CaptureForm({ busy, onCapture }: CaptureFormProps) {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    if (form.submit()) onCapture();
    else {
      requestAnimationFrame(() =>
        element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
    }
  }

  return (
    <form className="screenshot-pane screenshot-form" noValidate onSubmit={handleSubmit}>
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
      <DeviceFields />
      <TargetFields />
      <FormatFields />
      <button aria-busy={busy} className="button-primary screenshot-capture" type="submit">
        {busy ? (
          <LoaderCircle aria-hidden="true" className="screenshot-spin" size={16} />
        ) : (
          <Camera aria-hidden="true" size={16} />
        )}
        {busy ? t('capturing') : t('capture')}
      </button>
      <p className="screenshot-hint">{t('captureHint')}</p>
    </form>
  );
}
