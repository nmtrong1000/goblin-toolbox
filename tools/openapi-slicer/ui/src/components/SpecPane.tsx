import { useTranslation } from 'react-i18next';
import { DropOverlay } from '@goblin/ui-kit/components/DropOverlay';
import { useFileDrop } from '@goblin/ui-kit/hooks/useFileDrop';
import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import { OperationList } from '#/components/OperationList.tsx';
import { SpecInput } from '#/components/SpecInput.tsx';
import type { Spec } from '#/lib/readSpec.ts';

type SpecPaneProps = {
  text: string;
  spec: Spec;
  selected: readonly Operation[];
  target: { offset: number } | undefined;
  onText: (text: string) => void;
  onGoToLine: (line: number) => void;
  onFile: (file: File) => void;
  onToggle: (operation: Operation) => void;
  onClearSelection: () => void;
};

export function SpecPane(props: SpecPaneProps) {
  const { text, spec, selected, target, onText, onFile, onToggle, onClearSelection } = props;
  const { t } = useTranslation('openapi-slicer');
  const { dragging, dropProps } = useFileDrop(onFile);

  return (
    <section aria-label={t('inputTitle')} className="openapi-slicer-pane" {...dropProps}>
      <header className="openapi-slicer-pane-header">
        <h2 className="openapi-slicer-pane-title">{t('inputTitle')}</h2>
      </header>
      <div className="openapi-slicer-pane-body">
        <SpecInput
          detail={spec.status === 'error' ? spec.detail : undefined}
          onChange={onText}
          onGoToLine={props.onGoToLine}
          target={target}
          value={text}
        />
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
