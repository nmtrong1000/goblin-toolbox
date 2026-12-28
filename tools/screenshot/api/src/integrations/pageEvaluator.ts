/*
 * The functions run in an isolated world, so a page that replaces browser functions cannot change
 * their result. A page can block its main thread for ever; only a session that was opened before
 * can still stop it, so open the evaluator before the page loads. Only a closed connection ends a
 * synchronous request.
 */
import type { Page } from 'puppeteer-core';

export type PageEvaluator = Awaited<ReturnType<typeof openEvaluator>>;

export class TimeLimitError extends Error {}

export async function withLimit<T>(work: Promise<T>, limitMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new TimeLimitError('Time limit')), limitMs);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

export async function openEvaluator(page: Page, closeConnections: () => Promise<void>) {
  const session = await page.createCDPSession();

  async function run<A extends unknown[], R>(
    script: (...args: A) => R,
    args: A,
  ): Promise<Awaited<R>> {
    const { frameTree } = await session.send('Page.getFrameTree');
    const { executionContextId } = await session.send('Page.createIsolatedWorld', {
      frameId: frameTree.frame.id,
      worldName: 'screenshot',
    });
    const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
      functionDeclaration: script.toString(),
      executionContextId,
      arguments: args.map((value) => ({ value })),
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error('The page script failed');
    return result.value;
  }

  const evaluate = <A extends unknown[], R>(
    script: (...args: A) => R,
    args: A,
    limitMs: number,
  ): Promise<Awaited<R>> => withLimit(run(script, args), limitMs);

  return {
    evaluate,
    async evaluateOrStopPage<A extends unknown[], R>(script: (...args: A) => R, args: A) {
      const limitMs = 2000;
      const stopScripts = () =>
        Promise.all([
          session.send('Emulation.setScriptExecutionDisabled', { value: true }),
          session.send('Runtime.terminateExecution'),
        ]);
      for (const stop of [stopScripts, closeConnections]) {
        try {
          return await evaluate(script, args, limitMs);
        } catch (error) {
          if (error instanceof TimeLimitError) {
            await withLimit<unknown>(stop(), limitMs).catch(() => undefined);
          }
        }
      }
      return evaluate(script, args, limitMs);
    },
  };
}
