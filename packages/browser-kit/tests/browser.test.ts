import { PassThrough } from 'node:stream';
import chromium from '@sparticuz/chromium';
import type { Browser } from 'puppeteer-core';
import puppeteer from 'puppeteer-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrowser } from '@goblin/browser-kit';

const launch = vi.spyOn(puppeteer, 'launch');

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const result of launch.mock.settledResults) {
    if (result.type === 'fulfilled') await (result.value as Browser).close();
  }
  launch.mockClear();
});

describe('getBrowser', { timeout: 60_000 }, () => {
  it('starts one browser for parallel first calls and reuses it', async () => {
    const [first, second] = await Promise.all([getBrowser(), getBrowser()]);

    expect(second).toBe(first);
    expect(await getBrowser()).toBe(first);
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it('starts one new browser for parallel calls after a disconnect', async () => {
    const first = await getBrowser();
    await first.close();

    const [second, third] = await Promise.all([getBrowser(), getBrowser()]);

    expect(second).not.toBe(first);
    expect(second.connected).toBe(true);
    expect(third).toBe(second);
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('starts again after a failed launch', async () => {
    launch.mockRejectedValueOnce(new Error('No browser'));

    const failed = await Promise.allSettled([getBrowser(), getBrowser()]);

    expect(failed.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    expect(launch).toHaveBeenCalledTimes(1);
    expect((await getBrowser()).connected).toBe(true);
  });

  it('drops the unsafe switches of the serverless build only for untrusted pages', async () => {
    vi.stubEnv('CI', 'true');
    vi.spyOn(chromium, 'executablePath').mockResolvedValue('/chromium');
    const closed = {
      connected: false,
      close: async () => undefined,
      process: () => ({ stdio: Array.from({ length: 5 }, () => new PassThrough()) }),
    } as unknown as Browser;
    launch.mockResolvedValueOnce(closed).mockResolvedValueOnce(closed);
    const unsafe = [
      '--single-process',
      '--disable-web-security',
      '--allow-running-insecure-content',
      '--disable-site-isolation-trials',
    ];

    await getBrowser();
    await getBrowser({ untrustedPages: true });

    const [trusted, untrusted] = launch.mock.calls.map(([options]) => options?.args ?? []);
    expect(trusted).toEqual(chromium.args);
    expect(untrusted).toEqual([
      ...chromium.args.filter((arg) => !unsafe.includes(arg)),
      '--webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--disable-features=HttpsFirstBalancedMode',
      '--disable-checker-imaging',
      '--disable-gpu-compositing',
      '--block-new-web-contents',
    ]);
    expect(chromium.args).toEqual(expect.arrayContaining(unsafe));
  });
});
