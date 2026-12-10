import { useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { OutputFormat } from '@goblin/tool-mock-data-shared/schema';

const formats: { value: OutputFormat; key: string }[] = [
  { value: 'json', key: 'formatJson' },
  { value: 'xml', key: 'formatXml' },
  { value: 'csv', key: 'formatCsv' },
  { value: 'sql', key: 'formatSql' },
];

type OutputTabsProps = {
  value: OutputFormat;
  panelId: string;
  onChange: (format: OutputFormat) => void;
};

export function OutputTabs({ value, panelId, onChange }: OutputTabsProps) {
  const { t } = useTranslation('mock-data');
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent, index: number) {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: formats.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = (moves[event.key] + formats.length) % formats.length;
    onChange(formats[next].value);
    tabs.current[next]?.focus();
  }

  return (
    <div aria-label={t('outputFormat')} className="mock-data-tabs" role="tablist">
      {formats.map((format, index) => {
        const selected = format.value === value;
        return (
          <button
            aria-controls={panelId}
            aria-selected={selected}
            className="mock-data-tab"
            id={`mock-data-tab-${format.value}`}
            key={format.value}
            onClick={() => onChange(format.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            role="tab"
            tabIndex={selected ? 0 : -1}
            type="button"
          >
            {t(format.key)}
          </button>
        );
      })}
    </div>
  );
}
