/*
 * One limit for all tools, counted by the Vercel WAF rule whose rate limit ID is `ruleId`. The rule's
 * settings are in docs/DEPLOY_RUNBOOK.md, "Caching and firewall"; `retryAfterSeconds` is its window.
 * - The SDK checks nothing outside production and prints a warning for every call, so it is not called there.
 * - The SDK copies every header it gets. Large ones would make the check fail and skip the limit, so it
 *   gets only two.
 * - `blocked` means the firewall refused the check itself. A missing rule is logged by the SDK.
 * - The log has only the name of an error: a message can quote the client IP address.
 */
import { checkRateLimit } from '@vercel/firewall';
import type { NextFunction, Request, Response } from 'express';

const ruleId = 'tool-api';
const retryAfterSeconds = 60;
const checkTimeoutMs = 1000;

export async function rateLimit(request: Request, response: Response, next: NextFunction) {
  if (process.env.NODE_ENV !== 'production' || !(await isOverLimit(request))) {
    next();
    return;
  }
  response.setHeader('Retry-After', String(retryAfterSeconds));
  response.status(429).json({
    code: 'RATE_LIMITED',
    message: `Too many requests. Wait ${retryAfterSeconds} seconds, then send the same request again.`,
    retryAfterSeconds,
  });
}

async function isOverLimit(request: Request): Promise<boolean> {
  try {
    const { rateLimited, error } = await checkRateLimit(ruleId, {
      headers: { host: request.get('host') ?? '', 'x-real-ip': request.get('x-real-ip') ?? '' },
      timeout: checkTimeoutMs,
    });
    if (error === 'blocked') throw new Error('The firewall blocked the check');
    return rateLimited;
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify({
        level: 'error',
        requestId: request.requestId,
        message: 'Rate limit not checked',
        reason: error instanceof Error ? error.name : 'Unknown error',
      })}\n`,
    );
    return false;
  }
}
