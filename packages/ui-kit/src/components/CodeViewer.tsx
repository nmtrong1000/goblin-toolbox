/*
 * Not editable (no caret, no typing), but still focusable and selectable: keyboard users move the cursor to scroll, select
 * and copy, and open search with Ctrl/Cmd+F. The view is rebuilt when `extensions` changes, so pass
 * a stable array (e.g. one per language); text changes are pushed into the existing view.
 */
import { useEffect, useRef } from 'react';
import { defaultKeymap } from '@codemirror/commands';
import { foldGutter, foldKeymap } from '@codemirror/language';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { goblinEditorTheme } from '#/lib/editorTheme.ts';

type CodeViewerProps = {
  value: string;
  label: string;
  extensions: readonly Extension[];
  className?: string;
};

export function CodeViewer({ value, label, extensions, className }: CodeViewerProps) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef({ value, label });

  useEffect(() => {
    latest.current = { value, label };
  }, [value, label]);

  useEffect(() => {
    if (!parent.current) return;
    view.current = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          goblinEditorTheme,
          lineNumbers(),
          foldGutter(),
          highlightSelectionMatches(),
          keymap.of([...defaultKeymap, ...searchKeymap, ...foldKeymap]),
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          EditorView.contentAttributes.of({ 'aria-label': latest.current.label, tabindex: '0' }),
          ...extensions,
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

  const classes = ['common-code-viewer', className].filter(Boolean).join(' ');
  return <div className={classes} ref={parent} />;
}
