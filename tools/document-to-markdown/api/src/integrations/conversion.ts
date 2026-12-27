/*
 * Each conversion runs in its own child process, because only a process can be stopped at any
 * moment: native PDF code goes on after a worker thread is terminated, and no worker limit counts
 * its memory.
 *
 * This file is both the caller and the child: it starts itself, so it also works when the builder
 * bundles the whole service into one file.
 *
 * Memory: a function has 2 GB, so two conversions with maxMemoryMb each fit, and others wait. A
 * thread in the child watches the memory of the whole child, because the main thread cannot do it
 * while JavaScript is busy. The same thread ends a child whose parent is gone.
 *
 * Privacy: a library error can quote the document, so the child reports only that it failed, and
 * its stdout and stderr are dropped. It gets no secrets: its environment has only the library path.
 */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { DocumentKind } from '@goblin/tool-document-to-markdown-shared/document';

export type Conversion = { kind: DocumentKind; body: Uint8Array; charset: string | null };
export type ConversionFailure = 'invalid' | 'timeout' | 'outOfMemory';
export type ConversionOutcome = { markdown: string } | { failure: ConversionFailure };
type Options = {
  timeoutMs?: number;
  maxHeapMb?: number;
  maxMemoryMb?: number;
  signal?: AbortSignal;
};

const childArgument = 'convert-document';
const memorySignals = new Set<NodeJS.Signals>(['SIGKILL', 'SIGABRT']);
const maxRunning = 2;
const waiting = new Set<() => void>();
let running = 0;

/** An abort of `signal` ends the job with the outcome `timeout`. */
export async function runConversion(
  job: Conversion,
  { timeoutMs = 30_000, maxHeapMb = 640, maxMemoryMb = 800, signal }: Options = {},
): Promise<ConversionOutcome> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const stop = signal ? AbortSignal.any([timeout, signal]) : timeout;
  if (!(await takeTurn(stop))) return { failure: 'timeout' };
  try {
    return await convertInChild(job, maxHeapMb, maxMemoryMb, stop);
  } finally {
    giveTurn();
  }
}

function takeTurn(stop: AbortSignal) {
  if (stop.aborted) return false;
  if (running < maxRunning) {
    running += 1;
    return true;
  }
  return new Promise<boolean>((resolve) => {
    const start = () => {
      stop.removeEventListener('abort', leave);
      resolve(true);
    };
    const leave = () => {
      waiting.delete(start);
      resolve(false);
    };
    waiting.add(start);
    stop.addEventListener('abort', leave, { once: true });
  });
}

function giveTurn() {
  const [next] = waiting;
  if (!next) {
    running -= 1;
    return;
  }
  waiting.delete(next);
  next();
}

function convertInChild(
  job: Conversion,
  maxHeapMb: number,
  maxMemoryMb: number,
  stop: AbortSignal,
) {
  const child = fork(fileURLToPath(import.meta.url), [childArgument, String(maxMemoryMb)], {
    execArgv: [...process.execArgv, `--max-old-space-size=${maxHeapMb}`],
    env: { LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH },
    serialization: 'advanced',
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  return new Promise<ConversionOutcome>((resolve, reject) => {
    stop.addEventListener('abort', () => resolve({ failure: 'timeout' }), { once: true });
    child.on('message', (outcome) => resolve(outcome as ConversionOutcome));
    child.on('error', () => reject(new Error('The conversion process failed.')));
    child.on('exit', (_code, exitSignal) => {
      if (exitSignal && memorySignals.has(exitSignal)) resolve({ failure: 'outOfMemory' });
      else reject(new Error('The conversion process stopped without a result.'));
    });
    child.send(job, () => {});
  }).finally(() => {
    child.kill('SIGKILL');
  });
}

const converters = {
  pdf: async () => (await import('#/integrations/pdf.ts')).pdfToMarkdown,
  docx: async () => (await import('#/integrations/docx.ts')).docxToMarkdown,
  html: async () => (await import('#/integrations/html.ts')).htmlFileToMarkdown,
};

async function convert({ kind, body, charset }: Conversion): Promise<ConversionOutcome> {
  const toMarkdown = await converters[kind]();
  try {
    return { markdown: await toMarkdown(Buffer.from(body), charset) };
  } catch {
    return { failure: 'invalid' };
  }
}

const watchProcess = `
  const { maxMemoryBytes, parent } = require('node:worker_threads').workerData;
  setInterval(() => {
    if (process.memoryUsage.rss() < maxMemoryBytes && process.ppid === parent) return;
    process.kill(process.pid, 'SIGKILL');
  }, 10);
`;

function startChild(maxMemoryBytes: number) {
  const workerData = { maxMemoryBytes, parent: process.ppid };
  new Worker(watchProcess, { eval: true, execArgv: [], workerData });
  process.once('message', async (job) => {
    process.send?.(await convert(job as Conversion));
  });
}

if (process.argv[2] === childArgument) startChild(Number(process.argv[3]) * 1024 * 1024);
