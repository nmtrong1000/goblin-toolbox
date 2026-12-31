import { useTranslation } from 'react-i18next';
import { DropOverlay } from '@goblin/ui-kit/components/DropOverlay';
import { useFileDrop } from '@goblin/ui-kit/hooks/useFileDrop';
import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import { OperationList } from '#/components/OperationList.tsx';
import { SpecInput } from '#/components/SpecInput.tsx';
import { panelId, SpecTabs, tabId, type SpecView } from '#/components/SpecTabs.tsx';
import type { Spec } from '#/lib/readSpec.ts';

type SpecPaneProps = {
  text: string;
  spec: Spec;
  view: SpecView;
  onView: (view: SpecView) => void;
  selected: readonly Operation[];
  target: { offset: number } | undefined;
  onText: (text: string) => void;
  onGoToLine: (line: number) => void;
  onFile: (file: File) => void;
  onToggle: (operation: Operation) => void;
  onClearSelection: () => void;
};

export function SpecPane(props: SpecPaneProps) {
  const { text, spec, view, onView, selected, target, onText, onFile, onToggle, onClearSelection } =
    props;
  const { t } = useTranslation('openapi-slicer');
  const { dragging, dropProps } = useFileDrop(onFile);

  return (
    <section aria-label={t('inputTitle')} className="openapi-slicer-pane" {...dropProps}>
      <header className="openapi-slicer-pane-header">
        <h2 className="openapi-slicer-pane-title">{t('inputTitle')}</h2>
        <SpecTabs
          onView={onView}
          selected={selected.length}
          ready={spec.status === 'ready'}
          view={view}
        />
      </header>
      <div
        aria-labelledby={tabId('editor')}
        className="openapi-slicer-pane-body openapi-slicer-editor-panel"
        hidden={view !== 'editor'}
        id={panelId('editor')}
        role="tabpanel"
      >
        <SpecInput
          detail={spec.status === 'error' ? spec.detail : undefined}
          onChange={onText}
          onGoToLine={props.onGoToLine}
          target={target}
          value={text}
        />
      </div>
      <div
        aria-labelledby={tabId('operations')}
        className="openapi-slicer-pane-body"
        hidden={view !== 'operations'}
        id={panelId('operations')}
        role="tabpanel"
      >
        {spec.status === 'ready' && (
          <OperationList
            onClearSelection={onClearSelection}
            onToggle={onToggle}
            operations={spec.operations}
            selected={selected}
          />
        )}
      </div>
      {dragging && <DropOverlay hint={t('dropHint')} title={t('dropTitle')} />}
    </section>
  );
}
