import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { limits } from '@goblin/tool-openapi-slicer-shared/limits';
import type { SpecErrorCode } from '#/lib/readSpec.ts';

type SpecInputProps = {
  value: string;
  error: SpecErrorCode | undefined;
  inputRef: Ref<HTMLTextAreaElement>;
  onChange: (value: string) => void;
};

export function SpecInput({ value, error, inputRef, onChange }: SpecInputProps) {
  const { t, i18n } = useTranslation('openapi-slicer');
  const limit = new Intl.NumberFormat(i18n.language).format(limits.specLength);

  return (
    <div className="openapi-slicer-field">
      <label className="openapi-slicer-field-label" htmlFor="openapi-slicer-text">
        {t('textLabel')}
      </label>
      <textarea
        aria-describedby="openapi-slicer-text-error"
        aria-invalid={error !== undefined}
        className="openapi-slicer-input openapi-slicer-text"
        id="openapi-slicer-text"
        onChange={(event) => onChange(event.target.value)}
        ref={inputRef}
        spellCheck={false}
        value={value}
        wrap="off"
      />
      <p className="openapi-slicer-error" id="openapi-slicer-text-error" role="status">
        {error && t(`errors.${error}`, { limit })}
      </p>
      {!value && <p className="openapi-slicer-hint">{t('inputHint')}</p>}
    </div>
  );
}
