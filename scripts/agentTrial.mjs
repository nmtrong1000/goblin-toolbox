/*
 * Usage: node scripts/agentTrial.mjs --variant <name> --skill-dir <dir | none>
 *          [--task <id> | --group <tool | extra>] [--runs 3] [--out <dir>]
 *        node scripts/agentTrial.mjs --self-check
 * Runs the tasks of agentTrial/tasks.json with Claude Code (Haiku) against production, one run after
 * another, and records correctness and cost. See agentTrial/README.md.
 * The agent follows text that it downloads, so it gets only allow-listed environment variables and
 * runs in the OS sandbox of Claude Code. Never replace that with --dangerously-skip-permissions.
 * Writes: the run folder, and the tmp.* names that `mktemp` uses (macOS ignores TMPDIR for them).
 * --variant a is built from --skill-dir: the same skill without scripts/goblin.sh.
 * shortcut: "site" and "API" read the text of every tool input, also a file the agent writes, so
 * an address built at run time from parts is missed. Read the raw stream if in doubt.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { appendFile, copyFile, cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const trialDir = path.join(import.meta.dirname, 'agentTrial');
const siteHost = 'goblin-toolbox.vercel.app';
const timeLimitMs = 5 * 60 * 1000;
const tempDir = realpathSync(os.tmpdir());
const mktempNames = [`${tempDir}/tmp.*`, `${tempDir}/tmp.*/**`];
const runPrefix = 'agent-trial-run-';
const envNames = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'TMPDIR', 'TERM'];
const loginEnvNames = ['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CONFIG_DIR'];
const skillStep =
  "3. Run the first command of the guide's `Run` section, the one with `goblin.sh`.";
const skillStepA =
  "3. Run the `curl` command of the guide's `Run` section, the one without `goblin.sh`.";

function childEnv(env) {
  const names = [...envNames, ...loginEnvNames];
  return Object.fromEntries(Object.entries(env).filter(([key]) => names.includes(key)));
}

function settings(skillDir) {
  const skillFiles = skillDir
    ? [path.join(skillDir, 'skills'), path.join(skillDir, '.claude-plugin')]
    : [];
  return {
    permissions: { blockReadsOutsideWorkingDirectories: true },
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      network: { allowedDomains: [siteHost, '*.public.blob.vercel-storage.com'] },
      filesystem: {
        allowWrite: mktempNames,
        allowRead: [...skillFiles, ...mktempNames],
        denyRead: [
          '~/.ssh',
          '~/.aws',
          '~/.config',
          '~/.netrc',
          '~/.npmrc',
          '~/.docker',
          '~/.kube',
          '~/.git-credentials',
          '~/.gnupg',
          '~/Library/Keychains',
        ],
      },
      credentials: { envVars: [{ name: 'CLAUDE_CODE_OAUTH_TOKEN', mode: 'deny' }] },
    },
  };
}

function withoutScript(skillText) {
  const lines = skillText.split('\n');
  const index = lines.findIndex((line) => line.startsWith(skillStep));
  if (index < 0)
    throw new Error(`SKILL.md: step 3 does not start with the expected text: ${skillStep}`);
  lines[index] = skillStepA;
  const text = lines.join('\n');
  if (text.replace(skillStepA, '').includes('goblin.sh'))
    throw new Error('SKILL.md still names goblin.sh outside step 3');
  return text;
}

async function buildVariantA(source) {
  const target = await mkdtemp(path.join(tempDir, 'agent-trial-skill-'));
  const skill = 'skills/goblin-toolbox';
  await cp(path.join(source, '.claude-plugin'), path.join(target, '.claude-plugin'), {
    recursive: true,
  });
  await cp(path.join(source, skill), path.join(target, skill), {
    recursive: true,
    filter: (from) =>
      path.relative(path.join(source, skill), from).split(path.sep)[0] !== 'scripts',
  });
  const file = path.join(target, skill, 'SKILL.md');
  await writeFile(file, withoutScript(await readFile(file, 'utf8')));
  return target;
}

function selectTasks(all, { taskId, group = 'tool', skillDir }) {
  if (taskId) {
    const task = all.find((item) => item.id === taskId);
    if (!task) throw new Error(`Unknown task: ${taskId}`);
    if (task.noSkill && skillDir) throw new Error(`${taskId} needs --skill-dir none`);
    return [task];
  }
  const tasks = all.filter((task) => task.group === group && !(task.noSkill && skillDir));
  if (!tasks.length) throw new Error(`No task to run in group: ${group}`);
  return tasks;
}

function hasSymlink(dir) {
  return readdirSync(dir, { withFileTypes: true }).some(
    (entry) =>
      entry.isSymbolicLink() || (entry.isDirectory() && hasSymlink(path.join(dir, entry.name))),
  );
}

function isCorrect(task, parsed, { timedOut, passed }) {
  const siteOk = !task.site || parsed.siteContacted === (task.site === 'contacted');
  const apiOk = !task.api || parsed.apiCalled === (task.api === 'called');
  return !timedOut && passed && siteOk && apiOk;
}

function realTarget(file) {
  if (existsSync(file)) return realpathSync(file);
  return path.join(realTarget(path.dirname(file)), path.basename(file));
}

function writableByAgent(dir) {
  const [first] = path.relative(tempDir, dir).split(path.sep);
  return (
    first.startsWith('tmp.') || first.startsWith(runPrefix) || dir.startsWith('/private/tmp/claude')
  );
}

function parseStream(text) {
  const turns = new Map();
  const open = new Map();
  const toolUses = new Map();
  let init;
  let result;
  const turn = (id) => {
    if (!turns.has(id))
      turns.set(id, { tools: [], uncached: 0, cacheWrite: 0, cacheRead: 0, output: 0 });
    return turns.get(id);
  };
  for (const line of text.split('\n')) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === 'system' && event.subtype === 'init') init = event;
    else if (event.type === 'result') result = event;
    else if (event.type === 'stream_event' && event.event.type === 'message_start') {
      open.set(event.parent_tool_use_id, event.event.message.id);
      turn(event.event.message.id);
    } else if (event.type === 'stream_event' && event.event.type === 'message_delta') {
      const usage = event.event.usage;
      Object.assign(turn(open.get(event.parent_tool_use_id)), {
        uncached: usage.input_tokens,
        cacheWrite: usage.cache_creation_input_tokens,
        cacheRead: usage.cache_read_input_tokens,
        output: usage.output_tokens,
      });
    } else if (event.type === 'assistant') {
      const current = turn(event.message.id);
      for (const block of event.message.content) {
        if (block.type !== 'tool_use' || toolUses.has(block.id)) continue;
        toolUses.set(block.id, block);
        const { command, url, file_path: file, skill } = block.input;
        const detail = String(command ?? url ?? file ?? skill ?? '').replaceAll(/\s+/g, ' ');
        current.tools.push(`${block.name} ${detail.slice(0, 60)}`.trim());
      }
    }
  }
  const list = [...turns.values()].map(({ tools, ...usage }, index) => ({
    turn: index + 1,
    label: tools.join('; ') || 'text',
    inputTokens: usage.uncached + usage.cacheWrite + usage.cacheRead,
    outputTokens: usage.output,
    ...usage,
  }));
  const models = Object.values(result?.modelUsage ?? {});
  const total = (key, modelKey) =>
    models.length
      ? models.reduce((sum, model) => sum + model[modelKey], 0)
      : list.reduce((sum, item) => sum + item[key], 0);
  const uncachedInputTokens = total('uncached', 'inputTokens');
  const cacheWriteTokens = total('cacheWrite', 'cacheCreationInputTokens');
  const cacheReadTokens = total('cacheRead', 'cacheReadInputTokens');
  const calls = [...toolUses.values()].map((use) => JSON.stringify(use.input));
  return {
    turns: list,
    toolCalls: toolUses.size,
    uncachedInputTokens,
    cacheWriteTokens,
    cacheReadTokens,
    inputTokens: uncachedInputTokens + cacheWriteTokens + cacheReadTokens,
    outputTokens: total('output', 'outputTokens'),
    siteContacted: calls.some((call) => call.includes(siteHost)),
    apiCalled: calls.some(
      (call) => call.includes('/api/tools/') || /\bsh\s+\S*goblin\.sh\b/.test(call),
    ),
    denied: result?.permission_denials?.length ?? 0,
    plugins: (init?.plugins ?? []).map((plugin) => plugin.source),
    model: init?.model ?? 'unknown',
    sandboxed: init?.sandbox_enabled === true,
    finished: Boolean(result),
  };
}

function runClaude(prompt, cwd, skillDir) {
  const args = [
    '-p',
    prompt,
    '--model',
    'haiku',
    '--setting-sources',
    '',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--permission-mode',
    'acceptEdits',
    '--permission-prompts',
    'none',
    '--settings',
    JSON.stringify(settings(skillDir)),
    ...(skillDir ? ['--plugin-dir', skillDir] : []),
    '--allowedTools',
    'Skill',
    'Bash',
    `WebFetch(domain:${siteHost})`,
  ];
  const env = childEnv(process.env);
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, {
      cwd,
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const stop = () => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    };
    const interrupt = () => {
      stop();
      process.exit(130);
    };
    let stdout = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeLimitMs);
    process.once('SIGINT', interrupt);
    child.stdout.setEncoding('utf8').on('data', (data) => (stdout += data));
    child.on('error', reject);
    child.on('close', () => {
      clearTimeout(timer);
      process.off('SIGINT', interrupt);
      resolve({ stdout, timedOut });
    });
  });
}

async function runTask(task, run, { variant, skillDir, out }) {
  const cwd = await mkdtemp(path.join(tempDir, runPrefix));
  for (const file of task.fixtures)
    await copyFile(path.join(trialDir, 'fixtures', file), path.join(cwd, file));
  const started = Date.now();
  const { stdout, timedOut } = await runClaude(task.prompt, cwd, skillDir);
  const seconds = Math.round((Date.now() - started) / 1000);
  await writeFile(path.join(out, 'raw', `${variant}-${task.id}-${run}.jsonl`), stdout);
  const parsed = parseStream(stdout);
  if (!parsed.finished && !timedOut)
    throw new Error(
      `claude ended without a result for ${task.id}; see the raw stream in ${out}/raw`,
    );
  if (parsed.finished && !parsed.sandboxed)
    throw new Error('The agent ran without the sandbox: check --settings. Result not recorded.');
  const symlink = hasSymlink(cwd);
  const passed =
    !symlink && spawnSync(task.pass, { cwd, shell: true, timeout: 30_000 }).status === 0;
  const correct = isCorrect(task, parsed, { timedOut, passed });
  return { variant, task: task.id, run, correct, timedOut, symlink, seconds, cwd, ...parsed };
}

const tokens = (run) => run.inputTokens + run.outputTokens;
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) / 2)];
const yesNo = (value) => (value ? 'yes' : 'no');
const table = (head, rows) =>
  [head, head.map(() => '---'), ...rows]
    .map((row) => `| ${row.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`)
    .join('\n');

function summary(list) {
  const correct = list.filter((run) => run.correct);
  return {
    correct: correct.length,
    total: list.length,
    tokens: correct.length ? median(correct.map(tokens)) : '-',
    turns: correct.length ? median(correct.map((run) => run.turns.length)) : '-',
    deniedRuns: list.filter((run) => run.denied > 0).length,
  };
}

function report(variant, runs) {
  const tasks = Map.groupBy(runs, (run) => run.task);
  const head = [
    'task',
    'run',
    'correct',
    'turns',
    'tool calls',
    'input',
    'uncached',
    'cache write',
  ];
  head.push('cache read', 'output', 'seconds', 'site', 'API', 'denied', 'model');
  const rows = runs.map((r) => [
    r.task,
    r.run,
    yesNo(r.correct),
    r.turns.length,
    r.toolCalls,
    r.inputTokens,
    r.uncachedInputTokens,
    r.cacheWriteTokens,
    r.cacheReadTokens,
    r.outputTokens,
    r.seconds,
    yesNo(r.siteContacted),
    yesNo(r.apiCalled),
    r.denied,
    r.model,
  ]);
  const summaries = [...tasks].map(([id, list]) => {
    const item = summary(list);
    return [id, `${item.correct}/${item.total}`, item.tokens, item.turns, item.deniedRuns];
  });
  const summaryHead = [
    'task',
    'correct runs',
    'median total tokens (correct runs only)',
    'median turns (correct runs only)',
    'runs with a denied call',
  ];
  const perTurn = [...tasks].map(([id, list]) => {
    const correct = list.filter((run) => run.correct);
    const pool = correct.length ? correct : list;
    const run = pool.toSorted((a, b) => tokens(a) - tokens(b))[Math.floor((pool.length - 1) / 2)];
    const turns = run.turns.map((t) => [t.turn, t.label, t.inputTokens, t.outputTokens]);
    const kind = correct.length ? 'median cost of the correct runs' : 'no correct run';
    return `## ${id} (run ${run.run}, ${kind})\n\n${table(['turn', 'did', 'input', 'output'], turns)}`;
  });
  return [
    `# Agent trial: ${variant}`,
    `Model: ${[...new Set(runs.map((run) => run.model))].join(', ')}`,
    table(head, rows),
    '## Per task',
    table(summaryHead, summaries),
    ...perTurn,
    '',
  ].join('\n\n');
}

function selfCheck() {
  const run = parseStream(readFileSync(path.join(trialDir, 'sample.stream.jsonl'), 'utf8'));
  assert.equal(run.turns.length, 6);
  assert.equal(run.toolCalls, 5);
  assert.equal(run.uncachedInputTokens, 12);
  assert.equal(run.cacheWriteTokens, 12155);
  assert.equal(run.cacheReadTokens, 124366);
  assert.equal(run.inputTokens, 136533);
  assert.equal(run.outputTokens, 1590);
  assert.equal(run.siteContacted, true);
  assert.equal(
    run.turns[1].label,
    'Bash curl -sS --fail https://goblin-toolbox.vercel.app/llms.txt',
  );
  assert.equal(
    run.turns.reduce((sum, turn) => sum + turn.inputTokens + turn.outputTokens, 0),
    136533 + 1590,
  );
  assert.equal(run.denied, 1);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(run.model, 'claude-haiku-5-5');

  const all = JSON.parse(readFileSync(path.join(trialDir, 'tasks.json'), 'utf8'));
  const ids = (options) => selectTasks(all, options).map((task) => task.id);
  assert.equal(ids({ skillDir: '/s' }).length, 7);
  assert.equal(ids({ group: 'extra', skillDir: null }).length, 4);
  assert.ok(!ids({ group: 'extra', skillDir: '/s' }).includes('ac6-no-skill'));
  assert.throws(() => ids({ taskId: 'ac6-no-skill', skillDir: '/s' }), /--skill-dir none/);
  assert.equal(all.filter((task) => task.api === 'called').length, 9);

  const done = { timedOut: false, passed: true };
  assert.equal(isCorrect({ api: 'called' }, { apiCalled: false }, done), false);
  assert.equal(isCorrect({ api: 'called' }, { apiCalled: true }, done), true);
  assert.equal(isCorrect({ api: 'not-called' }, { apiCalled: true }, done), false);

  const fake = (correct, output, denied) => {
    const turns = Array(output);
    return { correct, denied, inputTokens: 0, outputTokens: output, turns };
  };
  const expected = { correct: 2, total: 3, tokens: 5, turns: 5, deniedRuns: 1 };
  assert.deepEqual(summary([fake(false, 1, 1), fake(true, 5, 0), fake(true, 7, 0)]), expected);

  const dir = mkdtempSync(path.join(tempDir, 'agent-trial-check-'));
  assert.equal(hasSymlink(dir), false);
  symlinkSync('/nowhere', path.join(dir, 'all.txt'));
  assert.equal(hasSymlink(dir), true);
  rmSync(dir, { recursive: true });
  assert.ok(all.every((task) => !/\s>+\s*\S/.test(task.pass.replaceAll('2>/dev/null', ''))));

  assert.deepEqual(childEnv({ PATH: '/bin', GITHUB_TOKEN: 'x', ANTHROPIC_API_KEY: 'y' }), {
    PATH: '/bin',
  });
  assert.equal(writableByAgent(path.join(tempDir, 'tmp.abc/out')), true);
  assert.equal(writableByAgent(path.join(tempDir, `${runPrefix}abc`)), true);
  assert.equal(writableByAgent(path.join(tempDir, 'agent-trial-results')), false);
  const skill = readFileSync(path.join(root, 'skills/goblin-toolbox/SKILL.md'), 'utf8');
  assert.ok(withoutScript(skill).includes(skillStepA));
  assert.throws(() => withoutScript('3. Something else.'), /step 3/);
  process.stdout.write('self-check passed\n');
}

async function main() {
  const { values } = parseArgs({
    options: {
      variant: { type: 'string' },
      'skill-dir': { type: 'string' },
      task: { type: 'string' },
      group: { type: 'string' },
      runs: { type: 'string', default: '3' },
      out: { type: 'string', default: path.join(os.tmpdir(), 'agent-trial-results') },
      'self-check': { type: 'boolean' },
    },
  });
  if (values['self-check']) return selfCheck();

  const { variant, task: taskId, group, 'skill-dir': skill } = values;
  const count = Number(values.runs);
  if (!/^[\w.-]+$/.test(variant ?? '') || !skill || !Number.isInteger(count) || count < 1)
    throw new Error(
      'Usage: --variant <name> --skill-dir <dir | none> [--task <id> | --group <tool | extra>] ' +
        '[--runs 3] [--out <dir>]',
    );
  let skillDir = skill === 'none' ? null : path.resolve(skill);
  if (skillDir && !existsSync(path.join(skillDir, 'skills/goblin-toolbox/SKILL.md')))
    throw new Error(`No skills/goblin-toolbox/SKILL.md in ${skillDir}`);
  const out = realTarget(path.resolve(values.out));
  if (!path.relative(root, out).startsWith('..')) throw new Error('--out must be outside the repo');
  if (writableByAgent(out))
    throw new Error('--out must be a folder that the agent cannot write to');
  const all = JSON.parse(await readFile(path.join(trialDir, 'tasks.json'), 'utf8'));
  const tasks = selectTasks(all, { taskId, group, skillDir });
  if (variant === 'a') {
    if (!skillDir) throw new Error('--variant a needs --skill-dir <repo root>');
    skillDir = await buildVariantA(skillDir);
  }

  await mkdir(path.join(out, 'raw'), { recursive: true });
  const results = path.join(out, `${variant}.jsonl`);
  for (const task of tasks) {
    for (let run = 1; run <= count; run++) {
      const record = await runTask(task, run, { variant, skillDir, out });
      await appendFile(results, `${JSON.stringify(record)}\n`);
      const lines = (await readFile(results, 'utf8'))
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l));
      const latest = new Map(lines.map((line) => [`${line.task} ${line.run}`, line]));
      await writeFile(path.join(out, `${variant}.md`), report(variant, [...latest.values()]));
      process.stdout.write(
        `${task.id} run ${run}: correct=${yesNo(record.correct)} turns=${record.turns.length} ` +
          `tools=${record.toolCalls} tokens=${tokens(record)} seconds=${record.seconds}\n`,
      );
    }
  }
  process.stdout.write(`Results: ${results} and ${variant}.md\n`);
}

await main();
