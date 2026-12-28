/*
 * CodeMirror would insert a dropped file at the pointer while the pane also replaces the whole
 * text with it, so its own file drop is turned off.
 */
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';

const base = [
  basicSetup,
  EditorView.lineWrapping,
  EditorView.domEventHandlers({ drop: (event) => Boolean(event.dataTransfer?.files.length) }),
];

export const jsonExtensions = [base, json()];
export const yamlExtensions = [base, yaml()];
