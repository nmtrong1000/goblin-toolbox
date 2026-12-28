import { createApp } from '@goblin/server-kit';
import { maxImageBytes } from '@goblin/tool-image-shrink-shared/options';
import tool from '#/routes/tool.ts';

const app = createApp({
  slug: 'image-shrink',
  routes: [{ path: '/api/tools/image-shrink', router: tool, binaryBodyLimit: maxImageBytes }],
});

export default app;
