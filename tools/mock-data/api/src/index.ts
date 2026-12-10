import { createApp } from '@goblin/server-kit';
import tool from '#/routes/tool.ts';

const app = createApp({
  slug: 'mock-data',
  routes: [{ path: '/api/tools/mock-data', router: tool }],
});

export default app;
