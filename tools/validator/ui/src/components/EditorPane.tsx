import type { Extension } from '@codemirror/state';
import { useTranslation } from 'react-i18next';
import { CodeEditor } from '@goblin/ui-kit/components/CodeEditor';
import { DropOverlay } from '@goblin/ui-kit/components/DropOverlay';
import { useFileDrop } from '@goblin/ui-kit/hooks/useFileDrop';

type EditorPaneProps = {
  id: string;
  title: string;
  label: string;
  value: string;
  limit: number;
  extensions: readonly Extension[];
  target?: { offset: number };
  onChange: (value: string) => void;
  onFile: (file: File) => void;
};

export function EditorPane({ id, title, label, value, limit, ...props }: EditorPaneProps) {
  const { t, i18n } = useTranslation('validator');
  const { dragging, dropProps } = useFileDrop(props.onFile);
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);
  const counts = { count: format.format(value.length), max: format.format(limit) };

  return (
    <section aria-labelledby={id} className="validator-pane" {...dropProps}>
      <div className="validator-pane-header">
        <h2 className="validator-pane-title" id={id}>
          {title}
        </h2>
        <span
          aria-label={t('characterCountLabel', counts)}
          className={
            value.length > limit ? 'validator-count validator-count-over' : 'validator-count'
          }
        >
          {t('characterCount', counts)}
        </span>
      </div>
      <CodeEditor
        className="validator-editor"
        extensions={props.extensions}
        label={label}
        onChange={props.onChange}
        target={props.target}
        value={value}
      />
      {dragging && <DropOverlay hint={t('dropHint')} title={t('dropTitle')} />}
    </section>
  );
}
