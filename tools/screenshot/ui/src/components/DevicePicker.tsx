import { useCallback, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { type DismissReason, useDismiss } from '@goblin/ui-kit/hooks/useDismiss';
import { DeviceSearch } from '#/components/DeviceSearch.tsx';
import { useFormContext } from '#/hooks/useFormContext.ts';

export function DevicePicker({ isActive }: { isActive: boolean }) {
  const { t } = useTranslation('screenshot');
  const { form, deviceList } = useFormContext();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback((reason: DismissReason) => {
    setOpen(false);
    if (reason === 'escape') trigger.current?.focus();
  }, []);
  useDismiss(root, open, close, { outsideClick: true });

  function toggle() {
    if (!open) deviceList.retry();
    setOpen(!open);
  }

  function choose(name: string) {
    form.set('device', name);
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      className="screenshot-picker"
      onBlur={({ relatedTarget }) => {
        if (relatedTarget && !root.current?.contains(relatedTarget)) setOpen(false);
      }}
      ref={root}
    >
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        className="screenshot-picker-button"
        data-active={isActive || undefined}
        onClick={toggle}
        ref={trigger}
        type="button"
      >
        <span className={isActive ? 'common-sr-only' : undefined}>{t('moreDevices')}</span>
        {isActive && <span>{form.values.device}</span>}
        <ChevronDown aria-hidden="true" size={16} />
      </button>
      {open && <DeviceSearch onChoose={choose} />}
    </div>
  );
}
