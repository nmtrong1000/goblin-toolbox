import { createApp } from '@goblin/server-kit';
import tool from '#/routes/tool.ts';

const app = createApp({
  slug: 'openapi-slicer',
  routes: [{ path: '/api/tools/openapi-slicer', router: tool }],
});

export default app;
