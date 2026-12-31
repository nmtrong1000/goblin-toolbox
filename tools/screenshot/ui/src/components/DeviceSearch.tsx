/* The focus stays in the search field; the arrow keys move a mark through the list. */
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFormContext } from '#/hooks/useFormContext.ts';
import { filterDevices } from '#/lib/filterDevices.ts';

const listId = 'screenshot-device-list';
const optionId = (index: number) => `${listId}-${index}`;

export function DeviceSearch({ onChoose }: { onChoose: (name: string) => void }) {
  const { t } = useTranslation('screenshot');
  const { form, deviceList } = useFormContext();
  const { devices, failed } = deviceList;
  const [query, setQuery] = useState('');
  const [marked, setMarked] = useState<number>();
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const found = filterDevices(devices ?? [], query);
  const chosen = found.findIndex(({ name }) => name === form.values.device);
  const current = marked ?? Math.max(chosen, 0);

  useEffect(() => field.current?.focus(), []);
  useEffect(() => {
    list.current?.children[current]?.scrollIntoView({ block: 'nearest' });
  }, [current, found.length]);

  function handleKeyDown(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && found.length > 0) {
      event.preventDefault();
      setMarked((current + step + found.length) % found.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const device = found[current];
      if (device) onChoose(device.name);
    }
  }

  const message = devices
    ? found.length === 0 && t('noDevices')
    : t(failed ? 'devicesFailed' : 'loadingDevices');

  return (
    <div className="screenshot-picker-panel">
      <div className="screenshot-search">
        <Search aria-hidden="true" size={16} />
        <input
          aria-activedescendant={found.length > 0 ? optionId(current) : undefined}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded="true"
          aria-label={t('searchDevices')}
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
            setMarked(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('searchDevices')}
          ref={field}
          role="combobox"
          spellCheck={false}
          value={query}
        />
      </div>
      <p className="screenshot-picker-message" role="status">
        {message}
      </p>
      <ul aria-label={t('moreDevices')} id={listId} ref={list} role="listbox">
        {found.map(({ name, width, height }, index) => (
          <li
            aria-selected={index === chosen}
            className="screenshot-option"
            data-marked={index === current || undefined}
            id={optionId(index)}
            key={name}
            onClick={() => onChoose(name)}
            onMouseDown={(event) => event.preventDefault()}
            role="option"
          >
            <span>{name}</span>
            <span className="screenshot-option-size">{`${width} × ${height}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
