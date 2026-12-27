import { createApp } from '@goblin/server-kit';
import { maxDocumentBytes } from '@goblin/tool-document-to-markdown-shared/document';
import tool from '#/routes/tool.ts';

const app = createApp({
  slug: 'document-to-markdown',
  routes: [
    {
      path: '/api/tools/document-to-markdown',
      router: tool,
      binaryBodyLimit: maxDocumentBytes,
    },
  ],
});

export default app;
