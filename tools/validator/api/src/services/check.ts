/*
 * A request inside the limits can still run for hours or need more memory than the function has.
 * Out of memory cannot be caught: it stops the process and every request in it. So each check
 * runs in its own worker thread, with a time limit and a memory limit.
 * Only a few checks may wait. Otherwise slow requests could make all others wait for minutes, and
 * the waiting documents would fill the memory of the main thread.
 * This file is also the code of the worker. Vercel deploys only files that are imported, so a
 * separate worker file would be missing there.
 */
import { parentPort, Worker, workerData } from 'node:worker_threads';
import { check, type CheckResult } from '@goblin/tool-validator-shared/check';
import { ValidatorError, type ValidatorErrorCode } from '@goblin/tool-validator-shared/errors';
import type { CheckRequest } from '@goblin/tool-validator-shared/schema';

type Answer = { result: CheckResult } | { code: ValidatorErrorCode; message: string };

const workerName = 'validator-check';
const maxRunning = 2;
const maxWaiting = 8;
const maxOldGenerationSizeMb = 640;
const waiting: (() => void)[] = [];
let running = 0;

if (workerData?.workerName === workerName) parentPort?.postMessage(answer(workerData.request));

export async function checkWithLimits(
  request: CheckRequest,
  limitMs = 10_000,
): Promise<CheckResult> {
  if (waiting.length >= maxWaiting) {
    throw new ValidatorError('BUSY', 'Too many checks are running. Try again in a minute.');
  }
  if (running >= maxRunning) await new Promise<void>((resolve) => waiting.push(resolve));
  else running += 1;
  try {
    const answered = await runWorker(request, limitMs);
    if ('result' in answered) return answered.result;
    throw new ValidatorError(answered.code, answered.message);
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

function answer(request: CheckRequest): Answer {
  try {
    return { result: check(request) };
  } catch (error) {
    if (error instanceof ValidatorError) return { code: error.code, message: error.message };
    throw error;
  }
}

async function runWorker(request: CheckRequest, limitMs: number): Promise<Answer> {
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { workerName, request },
    resourceLimits: { maxOldGenerationSizeMb },
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise<Answer>((resolve, reject) => {
      timer = setTimeout(
        () => resolve(failed(`The check did not finish in ${limitMs / 1000} seconds.`)),
        limitMs,
      );
      worker.once('message', resolve);
      worker.once('exit', () => resolve(failed('The check stopped too early.')));
      worker.once('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') {
          resolve(failed('The check needs too much memory.'));
        } else reject(error);
      });
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}

function failed(message: string): Answer {
  return { code: 'CHECK_FAILED', message };
}
