/*
 * Tabs move with the arrow keys and only the open one is in the Tab order (WAI-ARIA tabs pattern).
 * `ready` is false while the document cannot be read; the operations tab is then disabled.
 */
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

export type SpecView = 'editor' | 'operations';

type SpecTabsProps = {
  view: SpecView;
  selected: number;
  ready: boolean;
  onView: (view: SpecView) => void;
};

export const tabId = (view: SpecView) => `openapi-slicer-tab-${view}`;
export const panelId = (view: SpecView) => `openapi-slicer-panel-${view}`;

export function SpecTabs({ view, selected, ready, onView }: SpecTabsProps) {
  const { t } = useTranslation('openapi-slicer');
  const list = useRef<HTMLDivElement>(null);

  function move() {
    const next = view === 'editor' ? 'operations' : 'editor';
    if (next === 'operations' && !ready) return;
    onView(next);
    list.current?.querySelector<HTMLElement>(`#${tabId(next)}`)?.focus();
  }

  return (
    <div aria-label={t('inputTitle')} className="openapi-slicer-tabs" ref={list} role="tablist">
      {(['editor', 'operations'] as const).map((choice) => (
        <button
          aria-controls={panelId(choice)}
          aria-selected={choice === view}
          className="openapi-slicer-tab"
          disabled={choice === 'operations' && !ready}
          id={tabId(choice)}
          key={choice}
          onClick={() => onView(choice)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            move();
          }}
          role="tab"
          tabIndex={choice === view ? 0 : -1}
          type="button"
        >
          {t(`tabs.${choice}`)}
          {choice === 'operations' && selected > 0 && ` (${selected})`}
        </button>
      ))}
    </div>
  );
}
