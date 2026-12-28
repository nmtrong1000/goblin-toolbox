/*
 * The tool code is loaded by URL: the Host has no dependency on the tools, and the script and the
 * guides must work with real tools, not only with the test server.
 * Markdown to PDF and Screenshot need Chromium, so only their real request schema is used.
 */
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import {
  access,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import {
  createServer,
  type IncomingHttpHeaders,
  type RequestListener,
  type Server,
} from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

const repoFile = (name: string) => new URL(`../../${name}`, import.meta.url);
const script = fileURLToPath(repoFile('skills/goblin-toolbox/scripts/goblin.sh'));
const programs = ['curl', 'awk', 'sed', 'wc', 'mktemp', 'sleep', 'cat', 'rm', 'mv'];

interface Received {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
  time: number;
}

let server: Server;
let origin: string;
let folder: string;
let requests: Received[];
let answer: RequestListener;

const listen = async (listener: RequestListener) => {
  const started = createServer(listener).listen(0, '127.0.0.1');
  await once(started, 'listening');
  return { started, url: `http://127.0.0.1:${(started.address() as AddressInfo).port}` };
};

beforeEach(async () => {
  requests = [];
  answer = (_request, response) => response.end('ok');
  const { started, url } = await listen(async (request, response) => {
    const time = Date.now();
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const { method, headers } = request;
    requests.push({ method, url: request.url, headers, body: Buffer.concat(chunks), time });
    answer(request, response);
  });
  server = started;
  origin = url;
  folder = await mkdtemp(path.join(tmpdir(), 'goblin-script-'));
});

afterEach(async () => {
  server.close();
  await rm(folder, { recursive: true });
});

const inFolder = (name: string) => path.join(folder, name);
const save = (name: string, content: string | Buffer) => writeFile(inFolder(name), content);
const read = (name: string) => readFile(inFolder(name), 'utf8');
const exists = (name: string) =>
  access(inFolder(name)).then(
    () => true,
    () => false,
  );

const goblin = (args: string[], env?: NodeJS.ProcessEnv) => runShell([script, ...args], env);

async function runShell(args: string[], env: NodeJS.ProcessEnv = {}) {
  const shell = spawn('sh', args, {
    cwd: folder,
    env: { ...process.env, GOBLIN_TOOLBOX_URL: origin, ...env },
  });
  let stdout = '';
  shell.stdout.on('data', (chunk) => (stdout += chunk));
  const [code] = await once(shell, 'close');
  return { code, stdout };
}

async function onlyPrograms(names: string[]) {
  await mkdir(inFolder('bin'));
  for (const name of ['sh', ...names]) {
    const target = execFileSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' });
    await symlink(target.trim(), inFolder(`bin/${name}`));
  }
  return { PATH: inFolder('bin') };
}

async function fakeProgram(name: string, lines: string) {
  await mkdir(inFolder('bin'));
  await writeFile(inFolder(`bin/${name}`), `#!/bin/sh\n${lines}\n`, { mode: 0o755 });
  return { PATH: `${inFolder('bin')}:${process.env.PATH}` };
}

const convert = ['document-to-markdown', 'page.md', '--file', 'page.html', '--type', 'text/html'];

describe('goblin.sh: check, send and save', () => {
  it('T11a: sends the file once and saves the answer', async () => {
    await save('page.html', '<h1>Hi</h1>\n');
    answer = (_request, response) => response.end('# Hi');
    const result = await goblin([...convert, '--max-bytes', '4400000']);

    expect(result).toEqual({ code: 0, stdout: 'saved page.md (4 bytes)\n' });
    expect(await read('page.md')).toBe('# Hi');
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: '/api/tools/document-to-markdown',
      headers: { 'content-type': 'text/html' },
      body: Buffer.from('<h1>Hi</h1>\n'),
    });
    expect((await readdir(folder)).sort()).toEqual(['page.html', 'page.md']);
  });

  it('T11b: keeps an output file that exists and sends nothing', async () => {
    await save('page.html', '<h1>Hi</h1>');
    await save('page.md', 'old');
    const { code, stdout } = await goblin(convert);

    expect(code).toBe(2);
    expect(stdout).toMatch(/^error OUTPUT_EXISTS: .*\n$/);
    expect(requests).toHaveLength(0);
    expect(await read('page.md')).toBe('old');
  });

  it('T11b: keeps an output file that appears while the request runs', async () => {
    await save('page.html', '<h1>Hi</h1>');
    answer = async (_request, response) => {
      await save('page.md', 'old');
      response.end('new');
    };
    const { code, stdout } = await goblin(convert);

    expect(code).toBe(1);
    expect(stdout).toMatch(/^error OUTPUT_EXISTS: .*\n$/);
    expect(await read('page.md')).toBe('old');
  });

  it('T11c: stops when the input file is missing', async () => {
    const { code, stdout } = await goblin(convert);

    expect(code).toBe(2);
    expect(stdout).toMatch(/^error NO_INPUT: .*page\.html.*\n$/);
    expect(requests).toHaveLength(0);
  });

  it('T11c: stops when the input file is over the limit', async () => {
    await save('page.html', 'x'.repeat(11));
    const { code, stdout } = await goblin([...convert, '--max-bytes', '10']);

    expect(code).toBe(2);
    expect(stdout).toMatch(/^error TOO_LARGE: .*\n$/);
    expect(requests).toHaveLength(0);
  });

  it('T11c: sends an input file of exactly the limit', async () => {
    await save('page.html', 'x'.repeat(10));
    const { code, stdout } = await goblin([...convert, '--max-bytes', '10']);

    expect(code, stdout).toBe(0);
    expect(stdout).toBe('saved page.md (2 bytes)\n');
    expect(requests).toHaveLength(1);
  });

  it.each(programs)('T11d: names the missing program %s and sends nothing', async (missing) => {
    await save('page.html', '<h1>Hi</h1>');
    const env = await onlyPrograms(programs.filter((program) => program !== missing));
    const { code, stdout } = await goblin(convert, env);

    expect(code).toBe(2);
    expect(stdout).toMatch(new RegExp(`^error MISSING_PROGRAM: .*\\b${missing}\\b.*\\n$`));
    expect(requests).toHaveLength(0);
  });

  it.each([
    ['{"code":"INVALID_REQUEST","message":"bad"}', 'INVALID_REQUEST: bad'],
    [
      '{\n  "code": "INVALID_REQUEST",\n  "message": "no \\"code\\": \\"x\\" here"\n}',
      'INVALID_REQUEST: no "code": "x" here',
    ],
    ['<html>secret</html>', 'HTTP_400: no error body'],
  ])('T11e: prints the API error of the body %s and saves nothing', async (body, line) => {
    await save('page.html', '<h1>Hi</h1>');
    answer = (_request, response) => response.writeHead(400).end(body);

    expect(await goblin(convert)).toEqual({ code: 1, stdout: `error ${line}\n` });
    expect(await exists('page.md')).toBe(false);
  });

  it('T11e: says when the site cannot be reached', async () => {
    await save('page.html', '<h1>Hi</h1>');
    const { started, url } = await listen(() => {});
    started.close();
    const { code, stdout } = await goblin(convert, { GOBLIN_TOOLBOX_URL: url });

    expect(code).toBe(1);
    expect(stdout).toMatch(/^error UNREACHABLE: curl: .*\n$/);
    expect(await exists('page.md')).toBe(false);
  });

  it.each(['http://example.com', 'http://127.0.0.1:80@example.com', 'http://127.0.0.1:', ''])(
    'T11f: refuses the site address "%s" before curl runs',
    async (url) => {
      await save('page.html', '<h1>Hi</h1>');
      const env = await fakeProgram('curl', ': > curl-ran');
      const { code, stdout } = await goblin(convert, { ...env, GOBLIN_TOOLBOX_URL: url });

      expect(code).toBe(2);
      expect(stdout).toMatch(/^error BAD_ARGS: .*\n$/);
      expect(requests).toHaveLength(0);
      expect(await exists('curl-ran')).toBe(false);
    },
  );

  it('T11f: sends to goblin-toolbox.vercel.app when no test address is set', async () => {
    await save('page.html', '<h1>Hi</h1>');
    const env = await fakeProgram('curl', 'printf "%s\\n" "$@" > curl-args\nexit 7');
    const { code } = await goblin(convert, { ...env, GOBLIN_TOOLBOX_URL: undefined });

    expect(code).toBe(1);
    expect((await read('curl-args')).match(/^http.*$/gm)).toEqual([
      'https://goblin-toolbox.vercel.app/api/tools/document-to-markdown',
    ]);
  });

  it('T11g: saves the document and does not print it', async () => {
    await save('page.html', '<h1>Hi</h1>');
    answer = (_request, response) => response.end('secret document text');
    const { stdout } = await goblin(convert);

    expect(await exists('page.md')).toBe(true);
    expect(await read('page.md')).toBe('secret document text');
    expect(stdout).not.toContain('secret');
  });
});

describe('goblin.sh: 429', () => {
  it('T12a: waits and sends again until the answer is 200', { timeout: 20_000 }, async () => {
    await save('page.html', '<h1>Hi</h1>');
    answer = (_request, response) =>
      requests.length < 3
        ? response.writeHead(429, { 'retry-after': '2' }).end('{"code":"RATE_LIMITED"}')
        : response.end('done');
    const { code, stdout } = await goblin(convert);

    expect(code, stdout).toBe(0);
    expect(requests).toHaveLength(3);
    const [first, second, third] = requests.map(({ time }) => time);
    expect(second - first).toBeGreaterThanOrEqual(2000);
    expect(third - second).toBeGreaterThanOrEqual(2000);
    expect(requests.map(({ body }) => body.toString())).toEqual(Array(3).fill('<h1>Hi</h1>'));
    expect(await read('page.md')).toBe('done');
  });

  it('T12b: stops after 4 requests', { timeout: 20_000 }, async () => {
    await save('page.html', '<h1>Hi</h1>');
    answer = (_request, response) =>
      response
        .writeHead(429, { 'retry-after': '1' })
        .end('{"code":"RATE_LIMITED","message":"slow down","retryAfterSeconds":1}');
    const result = await goblin(convert);

    expect(result).toEqual({ code: 1, stdout: 'error RATE_LIMITED: slow down\n' });
    expect(requests).toHaveLength(4);
    expect(await exists('page.md')).toBe(false);
  });

  it.each([
    [undefined, '60'],
    ['Wed, 21 Oct 2026 07:28:00 GMT', '60'],
    ['120', '120'],
    ['121', '120'],
    ['99999999', '120'],
    ['99999999999999999999999', '120'],
  ])(
    'T12c: with Retry-After %s waits %s seconds, and does not save the old answer',
    async (retryAfter, seconds) => {
      await save('page.html', '<h1>Hi</h1>');
      const env = await fakeProgram('sleep', 'echo "$1" >> waits');
      answer = (_request, response) =>
        requests.length === 1
          ? response.writeHead(429, retryAfter ? { 'retry-after': retryAfter } : {}).end('busy')
          : response.end();
      const { stdout } = await goblin(convert, env);

      expect(stdout).toBe('saved page.md (0 bytes)\n');
      expect(await read('waits')).toBe(`${seconds}\n`);
      expect(requests).toHaveLength(2);
    },
  );
});

describe('goblin.sh: a tool that the script does not know', () => {
  const text = 'a "quote", a \\ backslash,\ta tab,\r\nế \u0001 \\n & end\n';

  it('T13: adds the text of a file to the JSON body', async () => {
    await save('in.txt', text);
    const args = ['--json', '{"a":1}', '--text', 'doc=in.txt', '--query', 'x=1'];
    const { code, stdout } = await goblin(['made-up-tool', 'out.txt', ...args]);

    expect(code, stdout).toBe(0);
    expect(stdout).toBe('saved out.txt (2 bytes)\n');
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: '/api/tools/made-up-tool?x=1',
      headers: { 'content-type': 'application/json' },
    });
    expect(JSON.parse(requests[0].body.toString())).toEqual({ doc: text, a: 1 });
  });

  it.each([
    ['two text fields', [], { one: text, two: 'no new line at the end', three: '' }],
    ['an empty object', ['--json', '{}'], { one: text }],
    ['an empty object on two lines', ['--json', ' {\n } '], { one: text }],
    ['an object on many lines', ['--json', '{\n\n  "b": {\n "c": "}" }\n}'], { one: text }],
  ])('T13: builds valid JSON from %s', async (_name, args, fields) => {
    for (const [field, content] of Object.entries(fields)) await save(`${field}.txt`, content);
    const texts = Object.keys(fields).flatMap((field) => ['--text', `${field}=${field}.txt`]);
    const { code, stdout } = await goblin(['made-up-tool', 'out.txt', ...args, ...texts]);

    expect(code, stdout).toBe(0);
    expect(requests).toHaveLength(1);
    expect(JSON.parse(requests[0].body.toString())).toEqual({
      ...fields,
      ...JSON.parse(args[1] ?? '{}'),
    });
  });

  it('T13: sends the bytes of a JSON file', async () => {
    await save('body.json', '{ "a": "ế" }\n');
    const { code, stdout } = await goblin(['made-up-tool', 'out.txt', '--json', '@body.json']);

    expect(code, stdout).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0].body.toString()).toBe('{ "a": "ế" }\n');
    expect(requests[0].headers['content-type']).toBe('application/json');
  });

  it('T13: handles 4 MB of text on one line', { timeout: 20_000 }, async () => {
    const long = '{"key":"a \\"value\\""},'.repeat(180_000);
    await save('in.txt', long);
    const { code, stdout } = await goblin(['made-up-tool', 'out.txt', '--text', 'doc=in.txt']);

    expect(code, stdout).toBe(0);
    expect(requests).toHaveLength(1);
    expect(JSON.parse(requests[0].body.toString()).doc === long).toBe(true);
  });

  it('T13e: refuses a text file that is not UTF-8', async () => {
    await save('in.txt', Buffer.from([0xe9]));
    const result = await goblin(['made-up-tool', 'out.txt', '--text', 'doc=in.txt']);

    expect(result).toEqual({ code: 2, stdout: 'error BAD_ARGS: in.txt is not UTF-8\n' });
    expect(requests).toHaveLength(0);
  });

  it('T13e: accepts 4 MB of UTF-8 text', { timeout: 20_000 }, async () => {
    const long = 'tiếng Việt\n'.repeat(260_000);
    await save('in.txt', long);
    const { code, stdout } = await goblin(['made-up-tool', 'out.txt', '--text', 'doc=in.txt']);

    expect(code, stdout).toBe(0);
    expect(JSON.parse(requests[0].body.toString()).doc === long).toBe(true);
  });

  it('T13e: sends the text file as it is when iconv is not installed', async () => {
    await save('in.txt', Buffer.from([0xe9]));
    const env = await onlyPrograms(programs);
    const { code, stdout } = await goblin(['made-up-tool', 'o.txt', '--text', 'doc=in.txt'], env);

    expect(code, stdout).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0].body.toString('latin1')).toContain('\u00e9');
  });

  it('T13b: downloads the file behind the link', async () => {
    answer = (request, response) =>
      request.url === '/file'
        ? response.end('%PDF-1.7 x')
        : response.end(JSON.stringify({ url: `${origin}/file`, expiresAt: 'x' }));
    const result = await goblin(['made-up-tool', 'out.pdf', '--json', '{}', '--download', 'url']);

    expect(result).toEqual({ code: 0, stdout: 'saved out.pdf (10 bytes)\n' });
    expect(await read('out.pdf')).toBe('%PDF-1.7 x');
  });

  it.each([
    ['a link that is gone', 404, '/file'],
    ['a link that redirects', 302, '/file'],
  ])('T13b: prints %s and saves nothing', async (_name, status, link) => {
    answer = (request, response) =>
      request.url === link
        ? response.writeHead(status, { location: '/other' }).end('no')
        : response.end(JSON.stringify({ url: `${origin}${link}` }));
    const result = await goblin(['made-up-tool', 'out.pdf', '--json', '{}', '--download', 'url']);

    expect(result).toEqual({ code: 1, stdout: `error DOWNLOAD_FAILED: ${origin}${link}\n` });
    expect(await exists('out.pdf')).toBe(false);
  });

  it('T13b: does not follow a link that is not https', async () => {
    answer = (_request, response) => response.end('{"url":"file:///etc/hosts"}');
    const result = await goblin(['made-up-tool', 'out.pdf', '--json', '{}', '--download', 'url']);

    expect(result).toEqual({ code: 1, stdout: 'error DOWNLOAD_FAILED: file:///etc/hosts\n' });
    expect(await exists('out.pdf')).toBe(false);
  });

  it('T13f: prints the link when the output file appears during the download', async () => {
    answer = async (request, response) => {
      if (request.url === '/file') await save('out.pdf', 'old');
      response.end(JSON.stringify({ url: `${origin}/file` }));
    };
    const { code, stdout } = await goblin(['made-up-tool', 'out.pdf', '--download', 'url']);

    expect(code).toBe(1);
    expect(stdout).toMatch(/^error OUTPUT_EXISTS: .*\n$/);
    expect(stdout).toContain(`${origin}/file`);
    expect(await read('out.pdf')).toBe('old');
  });

  it('T13f: prints the link when the downloaded file cannot be saved', async () => {
    const env = await fakeProgram('mv', 'exit 1');
    answer = (_request, response) => response.end(JSON.stringify({ url: `${origin}/file` }));
    const { code, stdout } = await goblin(['made-up-tool', 'out.pdf', '--download', 'url'], env);

    expect(code).toBe(1);
    expect(stdout).toMatch(/^error SAVE_FAILED: .*\n$/);
    expect(stdout).toContain(`${origin}/file`);
  });

  const dirty = `a\u001b[31m\u0007\u007f\tb${'ế'.repeat(5000)}`;

  it.each(['code', 'message', 'url'])(
    'T13g: cleans and cuts the %s that it prints',
    async (name) => {
      const fields = { code: 'X', message: 'm', url: 'u', [name]: dirty };
      const body = Object.entries(fields).map(([key, value]) => `"${key}":"${value}"`);
      answer = (_request, response) =>
        response.writeHead(name === 'url' ? 200 : 400).end(`{${body.join()}}`);
      const { code, stdout } = await goblin(['made-up-tool', 'out.txt', '--download', 'url']);

      expect(code).toBe(1);
      expect(Buffer.byteLength(stdout)).toBeLessThan(400);
      expect(stdout).toMatch(/^[^\p{Cc}\ufffd]*\n$/u);
      expect(stdout).toContain('a[31mbếế');
    },
  );

  it('T13g: cleans and cuts the response header that it prints', async () => {
    answer = (_request, response) => {
      response.socket?.end(
        `HTTP/1.1 200 OK\r\nx-info: a\u001b\u0007b${'c'.repeat(5000)}\r\n\r\nok`,
      );
    };
    const { stdout } = await goblin(['made-up-tool', 'out.txt', '--print-header', 'x-info']);

    expect(stdout).toBe(`saved out.txt (2 bytes) x-info: ab${'c'.repeat(298)}\n`);
  });

  it('T13c: prints the named response header', async () => {
    answer = (_request, response) =>
      response.writeHead(200, { 'X-Page-Ready': 'true' }).end('image');
    const args = ['--json', '{}', '--print-header', 'x-page-ready'];
    const { stdout } = await goblin(['made-up-tool', 'page.png', ...args]);

    expect(stdout).toBe('saved page.png (5 bytes) x-page-ready: true\n');
  });

  it.each(
    [
      ['../x', 'out.txt'],
      ['a b', 'out.txt'],
      ['made-up-tool'],
      ['made-up-tool', 'missing/out.txt'],
      ['made-up-tool', 'out.txt', '--secret'],
      ['made-up-tool', 'out.txt', '--secret', 'secret'],
      ['made-up-tool', 'out.txt', '--file', 'in.txt'],
      ['made-up-tool', 'out.txt', '--file', 'in.txt', '--type', 'a/b\nx-secret: 1'],
      ['made-up-tool', 'out.txt', '--file', 'in.txt', '--type', 'a/b', '--json', '{}'],
      ['made-up-tool', 'out.txt', '--json', '["secret"]'],
      ['made-up-tool', 'out.txt', '--text', 'in.txt'],
      ['made-up-tool', 'out.txt', '--text', 'a"b=in.txt'],
      ['made-up-tool', 'out.txt', '--query', 'a=b c'],
      ['made-up-tool', 'out.txt', '--max-bytes', '4MB'],
    ].map((args) => [args]),
  )('T13d: refuses the arguments %j', async (args) => {
    await save('in.txt', 'text');
    const { code, stdout } = await goblin(args);

    expect(code).toBe(2);
    expect(stdout).toMatch(/^error BAD_ARGS: .*\n$/);
    expect(stdout).not.toContain('secret');
    expect(requests).toHaveLength(0);
    expect(await readdir(folder)).toEqual(['in.txt']);
  });
});

const startTool = async (slug: string) => {
  const { default: app } = await import(repoFile(`tools/${slug}/api/src/index.ts`).href);
  const { started, url } = await listen(app);
  onTestFinished(() => void started.close());
  return url;
};

const sharp = createRequire(repoFile('tools/image-shrink/api/package.json'))('sharp');
const image = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#a64f35' } });

describe('goblin.sh with real tools', () => {
  it('T14: checks an OpenAPI file with Validator', async () => {
    await save('api.yaml', 'openapi: 3.0.3\ninfo:\n  title: Pets\n  version: "1"\npaths: {}\n');
    const args = ['--text', 'document=api.yaml', '--json', '{"kind":"openapi"}'];
    const env = { GOBLIN_TOOLBOX_URL: await startTool('validator') };
    const { code, stdout } = await goblin(['validator', 'out.json', ...args], env);

    expect(code, stdout).toBe(0);
    expect(stdout).toMatch(/^saved out\.json \(\d+ bytes\)\n$/);
    expect(JSON.parse(await read('out.json')).valid).toBe(true);
  });

  it('T14: makes a PNG smaller with Image Shrink', async () => {
    await save('big.png', await image(200, 100).png().toBuffer());
    const args = ['--file', 'big.png', '--type', 'application/octet-stream'];
    const env = { GOBLIN_TOOLBOX_URL: await startTool('image-shrink') };
    const { code, stdout } = await goblin(
      ['image-shrink', 'small.png', ...args, '--query', 'maxEdge=64'],
      env,
    );

    expect(code, stdout).toBe(0);
    expect(stdout).toMatch(/^saved small\.png \(\d+ bytes\)\n$/);
    const small = await readFile(inFolder('small.png'));
    expect(small.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect((await sharp(small).metadata()).width).toBe(64);
  });
});

async function readGuides(toolsFolder: string) {
  const slugs = await readdir(toolsFolder);
  const files = slugs.map((slug) => ({
    slug,
    file: path.join(toolsFolder, slug, 'docs/AGENT_GUIDE.md'),
  }));
  const guides = await Promise.all(
    files
      .filter(({ file }) => existsSync(file))
      .map(async ({ slug, file }) => ({ slug, text: await readFile(file, 'utf8') })),
  );
  return guides
    .filter(({ text }) => !text.includes('[TODO]'))
    .map(({ slug, text }) => {
      const run = text.split('\n## Run\n')[1]?.split('\n## ')[0] ?? '';
      const lines = [...run.matchAll(/^`?(sh goblin\.sh .*?)(?: && .*)?`?$/gm)];
      const blocks = [...run.matchAll(/```sh\n([\s\S]*?)```/g)].map(([, block]) => block);
      return {
        slug,
        text,
        lines: lines.map(([, line]) => line),
        blocks: blocks.filter((block) => !block.includes('sh goblin.sh ')),
      };
    });
}

interface GuideCase {
  files: Record<string, string | Buffer>;
  schema?: { file: string; name: string };
  check: (result: Buffer, command: string, stdout: string) => unknown;
}

const guides = await readGuides(fileURLToPath(repoFile('tools')));
const jsonIn = (slug: string, section: string) => {
  const text = guides.find((guide) => guide.slug === slug)?.text.split(`\n## ${section}\n`)[1];
  return /```json\n([\s\S]*?)```/.exec(text ?? '')?.[1] ?? '{}';
};
const petSpec = `openapi: 3.0.3
info: { title: Pets, version: '1' }
paths:
  /pets/{id}:
    get: { operationId: getPet, responses: { '200': { description: One pet } } }
  /pets:
    get: { operationId: listPets, responses: { '200': { description: All pets } } }
`;
const validatorExample = JSON.parse(jsonIn('validator', 'Example'));

const guideCases: Record<string, GuideCase | undefined> = {
  'document-to-markdown': {
    files: {
      'report.pdf': await readFile(
        repoFile('tools/document-to-markdown/api/tests/fixtures/vietnamese.pdf'),
      ),
    },
    check: (result) => expect(result.toString()).toContain('# Báo cáo quý 4'),
  },
  'image-shrink': {
    files: { 'photo.jpg': await image(2000, 1000).jpeg().toBuffer() },
    check: async (result) =>
      expect(await sharp(result).metadata()).toMatchObject({ format: 'jpeg', width: 1568 }),
  },
  'markdown-to-pdf': {
    files: { 'report.md': '# A "quote"\n' },
    schema: { file: 'tools/markdown-to-pdf/shared/src/options.ts', name: 'createPdfSchema' },
    check: (result) => expect(result.toString()).toBe('%PDF-1.7 x'),
  },
  'mock-data': {
    files: { 'request.json': jsonIn('mock-data', 'Example') },
    check: (result) => expect(JSON.parse(result.toString()).users).toHaveLength(3),
  },
  'openapi-slicer': {
    files: { 'openapi.yaml': petSpec, 'operations.json': jsonIn('openapi-slicer', 'Run') },
    check: (result, command) => {
      if (command.includes('/list')) {
        expect(result.toString()).toBe('GET\t/pets/{id}\tgetPet\nGET\t/pets\tlistPets\n');
      } else {
        expect(result.toString()).toContain('operationId: getPet');
        expect(result.toString()).not.toContain('listPets');
      }
    },
  },
  screenshot: {
    files: { 'request.json': '{"url":"https://example.com"}' },
    schema: {
      file: 'tools/screenshot/shared/src/request.ts',
      name: 'screenshotRequestSchema',
    },
    check: (result, _command, stdout) => {
      expect(result.toString()).toBe('image');
      expect(stdout).toMatch(/x-page-ready: true/i);
    },
  },
  validator: {
    files: {
      'data.json': validatorExample.document,
      'schema.json': validatorExample.schema,
      'openapi.yaml': petSpec,
    },
    check: (result, command) =>
      expect(JSON.parse(result.toString())).toMatchObject(
        command.includes('openapi') ? { valid: true } : { valid: false, errorCount: 2 },
      ),
  },
};

const apiError = '{"code":"INVALID_REQUEST","message":"bad"}';

async function strictTool(slug: string, { file, name }: { file: string; name: string }) {
  const { [name]: schema } = await import(repoFile(file).href);
  answer = (request, response) => {
    if (request.url === '/file') return response.end('%PDF-1.7 x');
    const { url, method, headers, body } = requests[requests.length - 1];
    const accepted =
      `${method} ${url}` === `POST /api/tools/${slug}` &&
      headers['content-type'] === 'application/json' &&
      schema.safeParse(JSON.parse(body.toString())).success;
    if (!accepted) return response.writeHead(400).end(apiError);
    response.setHeader('x-page-ready', 'true');
    return response.end(slug === 'screenshot' ? 'image' : `{"url":"${origin}/file"}`);
  };
  return origin;
}

const saveInputs = async (files: GuideCase['files']) => {
  for (const [name, content] of Object.entries(files)) await save(name, content);
};
const runIn = (command: string, url: string, env?: NodeJS.ProcessEnv) => {
  const local = command
    .replace('sh goblin.sh', `sh '${script}'`)
    .replaceAll('https://goblin-toolbox.vercel.app', url);
  return runShell(['-c', local], { ...env, GOBLIN_TOOLBOX_URL: url });
};
const newFiles = async (files: GuideCase['files']) =>
  (await readdir(folder)).filter((name) => name !== 'bin' && !(name in files));

async function runAgainstTool(slug: string, command: string, env?: NodeJS.ProcessEnv) {
  const guideCase = guideCases[slug];
  if (!guideCase) throw new Error(`Add test data for ${slug} to guideCases`);
  const { files, schema, check } = guideCase;
  await saveInputs(files);
  const url = schema ? await strictTool(slug, schema) : await startTool(slug);
  const { code, stdout } = await runIn(command, url, env);

  expect(code, stdout).toBe(0);
  const created = await newFiles(files);
  const result = created[0] ? await readFile(inFolder(created[0])) : Buffer.from(stdout);
  await check(result, command, stdout);
  return { created, stdout };
}

describe('goblin.sh lines in the agent guides', () => {
  it('T15: skips a tool without a guide and a new guide with [TODO]', async () => {
    const guide = (slug: string) => inFolder(`${slug}/docs/AGENT_GUIDE.md`);
    for (const slug of ['no-guide', 'new-tool', 'no-line', 'good']) {
      await mkdir(inFolder(`${slug}/docs`), { recursive: true });
    }
    await writeFile(guide('new-tool'), '# New\n\n## Run\n\n[TODO] Give the command.\n');
    await writeFile(
      guide('no-line'),
      '# Old\n\n## Run\n\nRead it.\n\n## Example\n\nsh goblin.sh x\n',
    );
    await writeFile(guide('good'), '# Good\n\n## Run\n\n`sh goblin.sh good a`\n');
    await save('.DS_Store', '');

    const found = (await readGuides(folder)).map(({ slug, lines }) => [slug, lines]);
    expect(Object.fromEntries(found)).toEqual({ 'no-line': [], good: ['sh goblin.sh good a'] });
  });

  it.each(guides)('T15: finds a line in the guide of $slug', ({ lines }) => {
    expect(lines).not.toEqual([]);
  });

  it.each(guides.flatMap(({ slug, lines }) => lines.map((line) => ({ slug, line }))))(
    'T15: gets the result of the tool with $line',
    async ({ slug, line }) => {
      const { created, stdout } = await runAgainstTool(slug, line);

      expect(created).toHaveLength(1);
      expect(stdout).toContain(`saved ${created[0]} (`);
    },
  );
});

const testedByTheirTool = ['document-to-markdown', 'image-shrink'];
const blocks = guides
  .filter(({ slug }) => !testedByTheirTool.includes(slug))
  .flatMap(({ slug, lines, blocks: found }) =>
    found.map((block, index) => ({
      slug,
      block,
      number: index + 1,
      files: guideCases[slug]?.files ?? {},
      outputs: lines.map((line) => /^sh goblin\.sh \S+ '(.*?)'/.exec(line)?.[1] ?? ''),
    })),
  );
const blockPrograms = ['curl', 'cat', 'rm', 'rmdir', 'cp', 'mv', 'grep'];

async function visibleTempFiles(names: string[]) {
  const env = await onlyPrograms(names);
  const mktemp = execFileSync('sh', ['-c', 'command -v mktemp'], { encoding: 'utf8' }).trim();
  const lines = `#!/bin/sh\nexec '${mktemp}' "$@" '${inFolder('temp.XXXXXX')}'\n`;
  await writeFile(inFolder('bin/mktemp'), lines, { mode: 0o755 });
  return env;
}

describe('curl blocks in the agent guides', () => {
  it.each(guides.filter(({ slug }) => !testedByTheirTool.includes(slug)))(
    'T16: finds a block in the guide of $slug',
    ({ blocks: found }) => {
      expect(found).not.toEqual([]);
    },
  );

  it.each(blocks)('T16: $slug, block $number gets the result', async ({ slug, block }) => {
    const env = await visibleTempFiles([...blockPrograms, 'jq']);
    const { created } = await runAgainstTool(slug, block, env);

    expect(created).toHaveLength(slug === 'validator' ? 0 : 1);
  });

  it.each(blocks)(
    'T16: $slug, block $number shows the API error and leaves no other file',
    async ({ slug, block, files }) => {
      await saveInputs(files);
      answer = (_request, response) => response.writeHead(400).end(apiError);
      const env = await visibleTempFiles([...blockPrograms, 'jq']);
      const { code, stdout } = await runIn(block, origin, env);

      expect(code).not.toBe(0);
      expect(requests).toHaveLength(1);
      expect(await newFiles(files)).toEqual(slug === 'screenshot' ? ['page.png'] : []);
      expect(slug === 'screenshot' ? await read('page.png') : stdout).toContain(apiError);
    },
  );

  it.each(blocks)('T16: $slug, block $number fails when the answer breaks off', async (item) => {
    await saveInputs(item.files);
    answer = (_request, response) => {
      response.writeHead(200, { 'content-length': 100, 'x-page-ready': 'true' });
      response.write('part', () => response.destroy());
    };
    const env = await visibleTempFiles([...blockPrograms, 'jq']);

    expect((await runIn(item.block, origin, env)).code).not.toBe(0);
  });

  it.each(blocks.filter(({ slug }) => !['validator', 'screenshot'].includes(slug)))(
    'T16: $slug, block $number keeps an output file that exists',
    async ({ block, files, outputs }) => {
      await saveInputs(files);
      for (const name of outputs) await save(name, 'old');
      const env = await visibleTempFiles([...blockPrograms, 'jq']);
      const { code } = await runIn(block, origin, env);

      expect(code).not.toBe(0);
      expect(requests).toHaveLength(0);
      expect((await newFiles(files)).sort()).toEqual([...outputs].sort());
      for (const name of outputs) expect(await read(name)).toBe('old');
    },
  );

  it.each(blocks.filter(({ block }) => /\bjq /.test(block)))(
    'T16: $slug, block $number sends nothing without jq',
    async ({ block, files }) => {
      await saveInputs(files);
      const { code } = await runIn(block, origin, await visibleTempFiles(blockPrograms));

      expect(code).not.toBe(0);
      expect(requests).toHaveLength(0);
      expect(await newFiles(files)).toEqual([]);
    },
  );
});
