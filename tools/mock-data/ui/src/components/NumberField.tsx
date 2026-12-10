/*
 * Keeps the typed text separately from the number, so an empty or half-typed field ("-", "1.") stays
 * on screen; it commits NaN for text that is not a number, which the schema check then flags.
 * When the value changes from outside (import, reuse seed), the text follows during render.
 */
import { useState } from 'react';

type NumberFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
};

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  invalid,
  describedBy,
  className,
}: NumberFieldProps) {
  const [text, setText] = useState(Number.isNaN(value) ? '' : String(value));
  const [shown, setShown] = useState(value);

  if (!Object.is(shown, value)) {
    setShown(value);
    const matches = text.trim() !== '' && Number(text) === value;
    if (!Number.isNaN(value) && !matches) setText(String(value));
  }

  return (
    <label className={`mock-data-field ${className ?? ''}`}>
      <span className="mock-data-field-label">{label}</span>
      <input
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="mock-data-input mock-data-input-number"
        inputMode="decimal"
        onChange={(event) => {
          setText(event.target.value);
          const trimmed = event.target.value.trim();
          onChange(trimmed === '' ? Number.NaN : Number(trimmed));
        }}
        step={step}
        type="number"
        value={text}
      />
    </label>
  );
}
