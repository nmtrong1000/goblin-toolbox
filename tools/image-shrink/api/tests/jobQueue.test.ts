import { describe, expect, it } from 'vitest';
import { runInQueue } from '#/services/jobQueue.ts';

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('runInQueue', () => {
  it('runs two jobs at a time, in order, and frees the place of a failed job', async () => {
    const started: number[] = [];
    const finish: ((error?: Error) => void)[] = [];
    const results = Promise.allSettled(
      [0, 1, 2, 3, 4].map((index) =>
        runInQueue(
          () =>
            new Promise<void>((resolve, reject) => {
              started.push(index);
              finish[index] = (error) => (error ? reject(error) : resolve());
            }),
        ),
      ),
    );
    await settled();
    expect(started).toEqual([0, 1]);

    finish[1](new Error('damaged'));
    await settled();
    expect(started).toEqual([0, 1, 2]);

    finish[0]();
    finish[2]();
    await settled();
    expect(started).toEqual([0, 1, 2, 3, 4]);

    finish[3]();
    finish[4]();
    expect((await results).map(({ status }) => status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
      'fulfilled',
      'fulfilled',
    ]);
  });

  it('makes a job that arrives after a finished one wait for its place', async () => {
    const started: number[] = [];
    const finish: (() => void)[] = [];
    const job = (index: number) =>
      runInQueue(
        () =>
          new Promise<void>((resolve) => {
            started.push(index);
            finish[index] = resolve;
          }),
      );
    const first = [0, 1, 2].map(job);
    await settled();
    finish[0]();
    await settled();
    const late = job(3);
    await settled();
    expect(started).toEqual([0, 1, 2]);

    finish[1]();
    await settled();
    expect(started).toEqual([0, 1, 2, 3]);

    finish[2]();
    finish[3]();
    await Promise.all([...first, late]);
  });
});
