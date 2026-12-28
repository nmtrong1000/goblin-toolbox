import { createApp } from '@goblin/server-kit';
import tool from '#/routes/tool.ts';

const app = createApp({
  slug: 'validator',
  routes: [{ path: '/api/tools/validator', router: tool }],
});

export default app;
