/*
 * YAML also reads JSON, so one language serves both and the editor is not rebuilt while the user
 * types. CodeMirror would insert a dropped file at the pointer while the pane also replaces the
 * whole text with it, so its own file drop is turned off.
 */
import { yaml } from '@codemirror/lang-yaml';
import { EditorView, placeholder } from '@codemirror/view';

export const editorExtensions = (placeholderText: string, describedBy: string) => [
  yaml(),
  placeholder(placeholderText),
  EditorView.contentAttributes.of({ 'aria-describedby': describedBy }),
  EditorView.domEventHandlers({ drop: (event) => Boolean(event.dataTransfer?.files.length) }),
];
