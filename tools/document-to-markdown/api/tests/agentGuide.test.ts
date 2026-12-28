/*
 * Runs the shell blocks of the guide as an agent would, with the site replaced by a local server.
 */
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest';
import app from '#/index.ts';

const run = promisify(execFile);
const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const fixture = (name: string) => new URL(`fixtures/${name}`, import.meta.url);

function block(section: string, language: string) {
  const text = guide.split(`\n## ${section}\n`)[1]?.split('\n## ')[0] ?? '';
  return text.split(`\`\`\`${language}\n`)[1]?.split('```')[0] ?? '';
}

describe('agent guide', () => {
  let server: ReturnType<typeof app.listen>;
  let folder: string;

  beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'agent-guide-'));
  });
  afterEach(() => rm(folder, { recursive: true }));

  function shell(script: string, env = process.env) {
    const { port } = server.address() as AddressInfo;
    const local = script.replaceAll(
      'https://goblin-toolbox.vercel.app',
      `http://127.0.0.1:${port}`,
    );
    return run('/bin/sh', ['-c', local], { cwd: folder, env });
  }
  const output = (name: string) => readFile(path.join(folder, name), 'utf8');

  it('has an example that the API accepts, with the result it shows', async () => {
    const { stdout } = await shell(block('Example', 'sh'));

    expect(stdout.trim()).toBe(block('Example', 'markdown').trim());
  });

  it('has a Run command that saves the Markdown', async () => {
    await copyFile(fixture('vietnamese.pdf'), path.join(folder, 'report.pdf'));
    const { stdout } = await shell(block('Run', 'sh'));

    expect(stdout).toBe('');
    expect(await output('report.md')).toContain('# Báo cáo quý 4');
  });

  it('has a Run command that prints the error and saves nothing when the API refuses', async () => {
    await copyFile(fixture('scanned.pdf'), path.join(folder, 'report.pdf'));
    const failure = await shell(block('Run', 'sh')).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: 22, stdout: expect.stringContaining('NO_TEXT_FOUND') });
    await expect(output('report.md')).rejects.toThrow('ENOENT');
  });

  it('has a Run command that does not print a part of a document as an error', async () => {
    await copyFile(fixture('vietnamese.pdf'), path.join(folder, 'report.pdf'));
    await writeFile(
      path.join(folder, 'curl'),
      '#!/bin/sh\nwhile [ "$1" != -o ]; do shift; done\necho PARTIAL > "$2"\nexit 18\n',
      { mode: 0o755 },
    );
    const env = { ...process.env, PATH: `${folder}:${process.env.PATH}` };
    const failure = await shell(block('Run', 'sh'), env).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: 18, stdout: '' });
    await expect(output('report.md')).rejects.toThrow('ENOENT');
  });

  it.each(['curl', 'mktemp'])('has a Run command that fails without %s', async (missing) => {
    await copyFile(fixture('vietnamese.pdf'), path.join(folder, 'report.pdf'));
    for (const program of ['curl', 'mktemp', 'cat', 'rm'].filter((name) => name !== missing)) {
      const { stdout } = await run('/bin/sh', ['-c', `command -v ${program}`]);
      await symlink(stdout.trim(), path.join(folder, program));
    }

    await expect(shell(block('Run', 'sh'), { PATH: folder })).rejects.toMatchObject({ code: 127 });
    await expect(output('report.md')).rejects.toThrow('ENOENT');
  });

  it('has a Run command that fails when the file does not exist', async () => {
    await expect(shell(block('Run', 'sh'))).rejects.toMatchObject({ code: expect.any(Number) });
    await expect(output('report.md')).rejects.toThrow('ENOENT');
  });
});
