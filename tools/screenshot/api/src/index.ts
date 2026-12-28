import { createApp } from '@goblin/server-kit';
import { createToolRouter } from '#/routes/tool.ts';

const app = createApp({
  slug: 'screenshot',
  routes: [{ path: '/api/tools/screenshot', router: createToolRouter() }],
});

export default app;
