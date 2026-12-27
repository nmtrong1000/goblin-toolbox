import type { DocumentKind } from '@goblin/tool-document-to-markdown-shared/document';

const kinds = new Map<string, DocumentKind>([
  ['.pdf', 'pdf'],
  ['.docx', 'docx'],
  ['.html', 'html'],
  ['.htm', 'html'],
]);

const extensionPattern = /\.[^.]*$/;

export const acceptedExtensions = [...kinds.keys()].join(',');

export function kindFromName(name: string): DocumentKind | undefined {
  return kinds.get(extensionPattern.exec(name)?.[0].toLowerCase() ?? '');
}

export function markdownName(name: string): string {
  return `${name.replace(extensionPattern, '')}.md`;
}
