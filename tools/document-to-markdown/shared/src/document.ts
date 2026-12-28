export const maxDocumentBytes = 4_400_000;

export const documentContentTypes = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  html: 'text/html',
} as const;

export type DocumentKind = keyof typeof documentContentTypes;
