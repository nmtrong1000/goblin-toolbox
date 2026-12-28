import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import type { Extension } from '@codemirror/state';
import type { SpecFormat } from '@goblin/tool-openapi-slicer-shared/schema';

export const languages: Record<SpecFormat, Extension[]> = { json: [json()], yaml: [yaml()] };
