/* `onDone` means that the number is finished: the user leaves the field or presses Enter. */
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

type NumberOptionProps = {
  label: string;
  value: string;
  min: number;
  max: number;
  invalid: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  onDone: () => void;
};

export function NumberOption({
  label,
  value,
  min,
  max,
  invalid,
  disabled,
  onChange,
  onDone,
}: NumberOptionProps) {
  const { t } = useTranslation('image-shrink');
  const errorId = useId();

  return (
    <div className="image-shrink-option">
      <label className="image-shrink-field">
        <span className="image-shrink-field-label">{label}</span>
        <input
          aria-describedby={invalid ? errorId : undefined}
          aria-invalid={invalid || undefined}
          className="image-shrink-input"
          disabled={disabled}
          inputMode="numeric"
          max={max}
          min={min}
          onBlur={onDone}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onDone();
          }}
          type="number"
          value={value}
        />
      </label>
      {invalid && (
        <span className="image-shrink-issue" id={errorId}>
          {t('outOfRange', { min, max })}
        </span>
      )}
    </div>
  );
}
