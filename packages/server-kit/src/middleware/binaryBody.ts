/*
 * express.raw is not used: it reads the rest of a too large body before it answers. Here the answer
 * goes out at once. The default iterator destroys the request when the loop stops early, which
 * resets the connection. resume() discards what still arrives, so the connection stays usable.
 */
import type { RequestHandler } from 'express';

const tooLarge = () =>
  Object.assign(new Error('The request body is too large.'), { type: 'entity.too.large' });

export function binaryBody(limit: number): RequestHandler {
  return async (request, _response, next) => {
    if (Number(request.headers['content-length']) > limit) throw tooLarge();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > limit) break;
      chunks.push(chunk);
    }
    if (size > limit) {
      request.resume();
      throw tooLarge();
    }
    request.body = Buffer.concat(chunks);
    next();
  };
}
