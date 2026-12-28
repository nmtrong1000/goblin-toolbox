import type { InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormContext } from '#/hooks/useFormContext.ts';
import type { FieldName } from '#/lib/form.ts';

type TextFieldProps = {
  name: Exclude<FieldName, 'device' | 'target' | 'format'>;
  label: string;
  input?: InputHTMLAttributes<HTMLInputElement>;
};

export function TextField({ name, label, input }: TextFieldProps) {
  const { t } = useTranslation('screenshot');
  const { form } = useFormContext();
  const invalid = form.shows(name);
  const errorId = `screenshot-${name}-error`;

  return (
    <div className="screenshot-field">
      <label className="common-field-label" htmlFor={`screenshot-${name}`}>
        {label}
      </label>
      <input
        {...input}
        aria-describedby={invalid ? errorId : undefined}
        aria-invalid={invalid || undefined}
        className="screenshot-input"
        id={`screenshot-${name}`}
        onBlur={() => form.touch(name)}
        onChange={(event) => form.set(name, event.target.value)}
        value={form.values[name]}
      />
      {invalid && (
        <p className="screenshot-field-error" id={errorId}>
          {t(`invalid.${name}`)}
        </p>
      )}
    </div>
  );
}
