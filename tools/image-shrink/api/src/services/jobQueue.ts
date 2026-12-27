/*
 * One image can need more than 0.5 GB while it is decoded, and Node would run four at once: more
 * than the 2 GB of the function. A finished job gives its place directly to the next one, so
 * `running` changes only when nobody waits.
 */
const places = 2;
const waiting: (() => void)[] = [];
let running = 0;

export async function runInQueue<T>(job: () => Promise<T>): Promise<T> {
  if (running < places) running += 1;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await job();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}
