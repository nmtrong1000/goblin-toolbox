/* With `binaryBodyLimit` (bytes), the body of any content type arrives as a Buffer instead of JSON. */
import express, { type Express, type RequestHandler, type Router } from 'express';
import { binaryBody } from '#/middleware/binaryBody.ts';
import { errorHandler, notFound } from '#/middleware/errors.ts';
import { rateLimit } from '#/middleware/rateLimit.ts';
import { requestId } from '#/middleware/requestId.ts';
import { requestLog } from '#/middleware/requestLog.ts';

export { invalidRequestMessage } from '#/lib/invalidRequest.ts';

export type ServiceRoute = { path: string; router: Router; binaryBodyLimit?: number };

export function createApp({ slug, routes }: { slug: string; routes: ServiceRoute[] }): Express {
  const app = express();

  app.use(requestId);
  app.use(requestLog);
  app.get(`/api/tools/${slug}/health`, (_request, response) => {
    response.json({ status: 'ok', service: slug });
  });
  app.use(`/api/tools/${slug}`, rateLimit);
  for (const { path, binaryBodyLimit } of routes) {
    if (binaryBodyLimit) app.use(path, binaryBody(binaryBodyLimit));
  }
  app.use(express.json({ limit: '4.49mb' }));
  for (const route of routes) {
    app.use(route.path, route.router);
  }
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export const requireCronSecret: RequestHandler = (request, response, next) => {
  if (
    !process.env.CRON_SECRET ||
    request.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    response.status(401).json({ code: 'UNAUTHORIZED', message: 'Unauthorized.' });
    return;
  }
  next();
};
