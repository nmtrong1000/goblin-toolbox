import type { FormEvent, ReactNode } from 'react';
import { AddressBar } from '#/components/AddressBar.tsx';
import { SettingsBar } from '#/components/SettingsBar.tsx';
import { TargetPicker } from '#/components/TargetPicker.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

type CaptureFormProps = { busy: boolean; onCapture: () => void; children: ReactNode };

export function CaptureForm({ busy, onCapture, children }: CaptureFormProps) {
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
    <form className="screenshot-window" noValidate onSubmit={handleSubmit}>
      <AddressBar busy={busy} />
      <SettingsBar />
      <div className="screenshot-body">
        <TargetPicker />
        {children}
      </div>
    </form>
  );
}
