/*
 * One large screenshot needs hundreds of megabytes in Chromium, so a process takes one at a time. Small
 * ones do not wait here.
 */
let lastTurn: Promise<unknown> = Promise.resolve();

export function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = lastTurn.then(work);
  lastTurn = turn.catch(() => undefined);
  return turn;
}
