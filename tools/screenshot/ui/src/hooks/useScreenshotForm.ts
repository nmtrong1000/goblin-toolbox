import { useState } from 'react';
import { invalidFields } from '#/lib/buildRequest.ts';
import { type FieldName, type FormValues, initialValues } from '#/lib/form.ts';

export function useScreenshotForm() {
  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState<ReadonlySet<FieldName>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const invalid = invalidFields(values);

  return {
    values,
    set: <K extends FieldName>(field: K, value: FormValues[K]) =>
      setValues((old) => ({ ...old, [field]: value })),
    touch: (field: FieldName) => setTouched((old) => new Set(old).add(field)),
    shows: (field: FieldName) => invalid.includes(field) && (submitted || touched.has(field)),
    submit: () => {
      setSubmitted(true);
      return invalid.length === 0;
    },
  };
}

export type ScreenshotForm = ReturnType<typeof useScreenshotForm>;
