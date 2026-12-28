import { describe, expect, it } from 'vitest';
import { ValidatorError } from '@goblin/tool-validator-shared/errors';
import { checkWithLimits } from '#/services/check.ts';

const json = (schema: unknown, document: unknown) => ({
  kind: 'json-schema' as const,
  schema: JSON.stringify(schema),
  document: JSON.stringify(document),
});
const slow = json({ pattern: '^(a+)+$' }, `${'a'.repeat(60)}!`);
const valid = { valid: true, errorCount: 0, errors: [] };
const errorCode = (check: Promise<unknown>) =>
  check.then(
    () => undefined,
    (error) => (error instanceof ValidatorError ? error.code : error),
  );

describe('checkWithLimits', () => {
  it('stops a slow pattern at the time limit and can check again', async () => {
    const startedAt = performance.now();
    expect(await errorCode(checkWithLimits(slow, 1_000))).toBe('CHECK_FAILED');
    expect(performance.now() - startedAt).toBeLessThan(5_000);
    expect(await checkWithLimits(json({ type: 'string' }, 'a'))).toEqual(valid);
  });

  it('does not block other work during a slow check', async () => {
    const check = errorCode(checkWithLimits(slow, 1_000));
    let turns = 0;
    const timer = setInterval(() => (turns += 1), 50);
    await check;
    clearInterval(timer);
    expect(turns).toBeGreaterThan(5);
  });

  it('answers more checks than can run at the same time', async () => {
    const checks = Array.from({ length: 5 }, () => checkWithLimits(json(true, 1)));
    expect(await Promise.all(checks)).toEqual(Array(5).fill(valid));
  });

  it('refuses a check when too many wait, and works again afterwards', async () => {
    const checks = Array.from({ length: 11 }, () => errorCode(checkWithLimits(slow, 300)));
    const startedAt = performance.now();
    expect(await checks[10]).toBe('BUSY');
    expect(performance.now() - startedAt).toBeLessThan(200);
    expect(await Promise.all(checks.slice(0, 10))).toEqual(Array(10).fill('CHECK_FAILED'));
    expect(await checkWithLimits(json(true, 1))).toEqual(valid);
  });

  it.each([
    ['a long enum', json({ items: { enum: ['x'.repeat(490_000)] } }, Array(25_000).fill(1))],
    [
      'a long property name',
      json(
        { additionalProperties: { contains: { type: 'integer' }, minContains: 1 } },
        { ['k'.repeat(1_700_000)]: Array(12_000).fill('a') },
      ),
    ],
  ])('survives %s that needs too much memory', { timeout: 30_000 }, async (_case, request) => {
    expect(await errorCode(checkWithLimits(request))).toBe('CHECK_FAILED');
    expect(await checkWithLimits(json(true, 1))).toEqual(valid);
  });

  it('passes on the error of the check', async () => {
    expect(await errorCode(checkWithLimits(json({ type: 'x' }, 1)))).toBe('INVALID_SCHEMA');
  });
});
