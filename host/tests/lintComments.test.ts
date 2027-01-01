import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');
const directory = mkdtempSync(path.join(tmpdir(), 'lint-comments-'));
const config = path.join(directory, 'config.json');
writeFileSync(
  config,
  JSON.stringify({
    jsPlugins: [path.join(root, 'scripts/lintComments.mjs')],
    rules: { 'comments/header-only': 'error' },
  }),
);
afterAll(() => rmSync(directory, { recursive: true }));

function lint(code: string) {
  const file = path.join(directory, 'sample.tsx');
  writeFileSync(file, code);
  const oxlint = path.join(root, 'node_modules/.bin/oxlint');
  const { status, stdout } = spawnSync(oxlint, ['-c', config, '--format', 'unix', file], {
    encoding: 'utf8',
  });
  return { status, hits: stdout.match(/header-only/g)?.length ?? 0 };
}

it('accepts a header after a shebang, and comment marks inside text', () => {
  const code = "#!/usr/bin/env node\n/*\n * Why.\n */\nexport const url = 'https://a.b/* c */';\n";
  expect(lint(code)).toEqual({ status: 0, hits: 0 });
});

it.each([
  ['on its own line', 'export const a = 1;\n// note\nexport const b = 2;\n'],
  ['after code', 'export const a = 1; // note\n'],
  ['as JSDoc', 'export const a = 1;\n/** Note. */\nexport const b = 2;\n'],
  ['in JSX', 'export const A = () => <p>{/* note */}</p>;\n'],
  ['at the end of the file', 'export const a = 1;\n// note\n'],
])('refuses a comment %s', (_case, code) => {
  expect(lint(code)).toEqual({ status: 1, hits: 1 });
});
