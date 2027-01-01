/*
 * Runs the guide's own commands in a shell against the local API: only the site address is replaced.
 * Files are read back with sharp, so a saved error message cannot pass as an image.
 * The content type is tested because Vercel refuses some files that curl sends with its default type, a form.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import app from '#/index.ts';

const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const commandIn = (section: string) =>
  new RegExp(`## ${section}\\n[\\s\\S]*?\`\`\`sh\\n([\\s\\S]*?)\`\`\``).exec(guide)?.[1] ?? '';

let server: Server;
let folder: string;
let requests: number;
let contentType: string | undefined;
let answer: RequestListener;

beforeEach(async () => {
  requests = 0;
  answer = app;
  server = createServer((request, response) => {
    requests += 1;
    contentType = request.headers['content-type'];
    answer(request, response);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  folder = await mkdtemp(path.join(tmpdir(), 'image-shrink-guide-'));
});

afterEach(async () => {
  server.close();
  await rm(folder, { recursive: true });
});

async function run(command: string, env: NodeJS.ProcessEnv = process.env) {
  const { port } = server.address() as AddressInfo;
  const local = command.replaceAll('https://goblin-toolbox.vercel.app', `http://127.0.0.1:${port}`);
  const shell = spawn('/bin/sh', ['-c', local], { cwd: folder, env });
  let output = '';
  shell.stdout.on('data', (chunk) => (output += chunk));
  shell.stderr.on('data', (chunk) => (output += chunk));
  const [code] = await once(shell, 'close');
  return { code, output };
}

const inFolder = (name: string) => path.join(folder, name);
const image = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#a64f35' } });
const exists = (name: string) =>
  access(inFolder(name)).then(
    () => true,
    () => false,
  );

describe('agent guide', () => {
  it('has an example that the API accepts', async () => {
    await image(2000, 1000).png().toFile(inFolder('screenshot.png'));
    const { code, output } = await run(commandIn('Example'));

    expect(code, output).toBe(0);
    const { format, width, height } = await sharp(inFolder('screenshot-small.webp')).metadata();
    expect({ format, width, height }).toEqual({ format: 'webp', width: 1000, height: 500 });
  });

  it('saves the smaller image with the Run command', async () => {
    await image(4000, 3000).jpeg().toFile(inFolder('photo.jpg'));
    const { code, output } = await run(commandIn('Run'));

    expect(code, output).toBe(0);
    expect(output).toContain('photo-small.jpg');
    const { format, width, height } = await sharp(inFolder('photo-small.jpg')).metadata();
    expect({ format, width, height }).toEqual({ format: 'jpeg', width: 1568, height: 1176 });
  });

  it.each([
    ['Run', 'photo.jpg'],
    ['Example', 'screenshot.png'],
  ])('does not send the image of the %s command as a form', async (section, name) => {
    await image(100, 100).toFile(inFolder(name));
    const { code, output } = await run(commandIn(section));

    expect(code, output).toBe(0);
    expect(contentType).toBe('application/octet-stream');
  });

  it.each([
    ['a file of 6 MB', Buffer.alloc(6_000_000, 'ffd8ffe0', 'hex'), 'larger than 4,400,000 bytes'],
    ['a text file', Buffer.from('Just notes'), 'not a PNG, JPEG or WebP image'],
  ])('stops the Run command before any request for %s', async (_name, content, message) => {
    await writeFile(inFolder('photo.jpg'), content);
    const { code, output } = await run(commandIn('Run'));

    expect(code).toBe(1);
    expect(output).toContain(message);
    expect(requests).toBe(0);
    expect(await exists('photo-small.jpg')).toBe(false);
  });

  it('keeps a file that already has the output name', async () => {
    await image(100, 100).jpeg().toFile(inFolder('photo.jpg'));
    await writeFile(inFolder('photo-small.jpg'), 'mine');
    const { code, output } = await run(commandIn('Run'));

    expect(code).toBe(1);
    expect(output).toContain('already exists');
    expect(await readFile(inFolder('photo-small.jpg'), 'utf8')).toBe('mine');
  });

  it('keeps a file that already has the output name of the Example', async () => {
    await image(100, 100).png().toFile(inFolder('screenshot.png'));
    await writeFile(inFolder('screenshot-small.webp'), 'mine');
    const { code } = await run(commandIn('Example'));

    expect(code).not.toBe(0);
    expect(requests).toBe(0);
    expect(await readFile(inFolder('screenshot-small.webp'), 'utf8')).toBe('mine');
  });

  it('prints no image data and saves nothing when the download breaks', async () => {
    await image(100, 100).jpeg().toFile(inFolder('photo.jpg'));
    answer = (_request, response) => {
      response.writeHead(200, { 'content-length': 200_000 });
      response.write(Buffer.alloc(100_000, 'ffd8ffe0', 'hex'), () => response.destroy());
    };
    const { code, output } = await run(commandIn('Run'));

    expect(code).not.toBe(0);
    expect(output.length).toBeLessThan(500);
    expect(await exists('photo-small.jpg')).toBe(false);
  });

  it('saves nothing when the answer is not an image', async () => {
    await image(100, 100).jpeg().toFile(inFolder('photo.jpg'));
    answer = (_request, response) => response.end('<html>Sign in</html>');
    const { code, output } = await run(commandIn('Run'));

    expect(code).toBe(1);
    expect(output).toContain('the answer is not an image');
    expect(await exists('photo-small.jpg')).toBe(false);
  });

  it.each(['-photo.jpg', '-', "it's; @my, photo $(x).jpg"])(
    'accepts the file name %s',
    async (name) => {
      await image(2000, 1000).jpeg().toFile(inFolder(name));
      const command = commandIn('Run').replace("'photo.jpg'", `'${name.replace("'", "'\\''")}'`);
      const { code, output } = await run(command);

      expect(code, output).toBe(0);
      expect((await sharp(inFolder('photo-small.jpg')).metadata()).width).toBe(1568);
    },
  );

  it('shows the API error and saves no file', async () => {
    await writeFile(inFolder('photo.jpg'), Buffer.from('ffd8ffe000104a4649460001', 'hex'));
    const { code, output } = await run(commandIn('Run'));

    expect(code).not.toBe(0);
    expect(output).toContain('INVALID_IMAGE');
    expect(await exists('photo-small.jpg')).toBe(false);
  });

  it.each(['wc', 'od', 'tr', 'mktemp', 'cat', 'rm', 'curl'])(
    'names the missing program %s and sends nothing',
    async (missing) => {
      await image(100, 100).jpeg().toFile(inFolder('photo.jpg'));
      await mkdir(inFolder('bin'));
      for (const tool of ['wc', 'od', 'tr', 'mktemp', 'cat', 'rm', 'curl']) {
        if (tool === missing) continue;
        const found = ['/usr/bin', '/bin'].map((dir) => path.join(dir, tool));
        const target =
          (await access(found[0]).then(
            () => found[0],
            () => found[1],
          )) ?? '';
        await symlink(target, inFolder(`bin/${tool}`));
      }
      const { code, output } = await run(commandIn('Run'), { PATH: inFolder('bin') });

      expect(code).toBe(1);
      expect(output).toContain(`${missing} is not installed`);
      expect(requests).toBe(0);
    },
  );
});
