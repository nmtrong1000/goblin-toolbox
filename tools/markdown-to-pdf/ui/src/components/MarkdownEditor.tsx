import { basicSetup } from 'codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { EditorView } from '@codemirror/view';
import { CodeEditor } from '@goblin/ui-kit/components/CodeEditor';

type MarkdownEditorProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

const extensions = [basicSetup, markdown(), EditorView.lineWrapping];

export function MarkdownEditor({ label, value, onChange }: MarkdownEditorProps) {
  return (
    <CodeEditor
      className="mdpdf-codemirror"
      extensions={extensions}
      label={label}
      onChange={onChange}
      value={value}
    />
  );
}
