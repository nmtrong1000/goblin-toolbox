import { useRef } from 'react';
import { Eraser, Upload } from 'lucide-react';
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
  onText: (text: string) => void;
  onFile: (file: File) => void;
  onToggle: (operation: Operation) => void;
  onClearSelection: () => void;
};

export function SpecPane(props: SpecPaneProps) {
  const { text, spec, selected, onText, onFile, onToggle, onClearSelection } = props;
  const { t } = useTranslation('openapi-slicer');
  const { dragging, dropProps } = useFileDrop(onFile);
  const input = useRef<HTMLTextAreaElement>(null);

  return (
    <section aria-label={t('inputTitle')} className="openapi-slicer-pane" {...dropProps}>
      <header className="openapi-slicer-pane-header">
        <h2 className="openapi-slicer-pane-title">{t('inputTitle')}</h2>
        <label className="openapi-slicer-button openapi-slicer-upload">
          <Upload aria-hidden="true" size={18} />
          {t('openFile')}
          <input
            accept=".json,.yaml,.yml"
            className="common-sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) onFile(file);
            }}
            type="file"
          />
        </label>
        <button
          className="openapi-slicer-button"
          disabled={!text}
          onClick={() => {
            onText('');
            input.current?.focus();
          }}
          type="button"
        >
          <Eraser aria-hidden="true" size={18} />
          {t('clear')}
        </button>
      </header>
      <div className="openapi-slicer-pane-body">
        <SpecInput
          error={spec.status === 'error' ? spec.code : undefined}
          inputRef={input}
          onChange={onText}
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
