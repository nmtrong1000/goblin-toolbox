/*
 * Every editor has CodeMirror's `basicSetup` (line numbers, undo, search, folding); a tool passes only
 * its language and its own extras in `extensions`.
 * CodeMirror owns the document while the user types: outside values are pushed in only when they
 * differ from the editor's text, so typing never resets the cursor. The view is rebuilt when
 * `extensions` changes, so pass a stable array. A new `target` object moves the cursor even when its
 * offset did not change. The offset counts in the editor's text, where every line break is one
 * character, also for CRLF input. The effects must keep their order: create, value, target.
 */
import { useEffect, useRef } from 'react';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { goblinEditorTheme } from '#/lib/editorTheme.ts';

type CodeEditorProps = {
  value: string;
  label: string;
  extensions: readonly Extension[];
  onChange: (value: string) => void;
  target?: { offset: number };
  invalid?: boolean;
  className?: string;
};

export function CodeEditor({
  value,
  label,
  extensions,
  onChange,
  target,
  invalid = false,
  className,
}: CodeEditorProps) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef({ value, label, onChange });

  useEffect(() => {
    latest.current = { value, label, onChange };
  }, [value, label, onChange]);

  useEffect(() => {
    if (!parent.current) return;
    view.current = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          goblinEditorTheme,
          basicSetup,
          ...extensions,
          EditorView.contentAttributes.of({ 'aria-label': latest.current.label }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) latest.current.onChange(update.state.doc.toString());
          }),
        ],
      }),
    });
    return () => {
      view.current?.destroy();
      view.current = null;
    };
  }, [extensions]);

  useEffect(() => {
    const current = view.current;
    if (current && current.state.doc.toString() !== value) {
      current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } });
    }
  }, [value]);

  useEffect(() => {
    view.current?.contentDOM.setAttribute('aria-label', label);
  }, [label]);

  useEffect(() => {
    view.current?.contentDOM.setAttribute('aria-invalid', String(invalid));
  }, [invalid, extensions]);

  useEffect(() => {
    const current = view.current;
    if (!current || !target) return;
    const anchor = Math.max(0, Math.min(target.offset, current.state.doc.length));
    current.dispatch({
      selection: { anchor },
      effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
    });
    current.focus();
  }, [target]);

  const classes = ['common-code-editor', className].filter(Boolean).join(' ');
  return <div className={classes} ref={parent} />;
}
