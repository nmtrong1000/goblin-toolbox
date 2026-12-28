import { describe, expect, it } from 'vitest';
import { agentGuideError, buildLlmsTxt, guideSummary } from '#/catalog/agentGuideRules.ts';

const sections = [
  'When to use',
  'Request',
  'Run',
  'Check the result',
  'Errors',
  'Limits',
  'Privacy',
  'Example',
];

const errorRow = '| 429 | `RATE_LIMITED` | See the rules in /llms.txt |';

const guideWith = (names: string[], summary = 'Summary.', errors = errorRow) =>
  `# Title\n\n${summary}\n\n${names
    .map((name) => `## ${name}\n\n${name === 'Errors' ? errors : 'Text.'}\n`)
    .join('\n')}`;

const byteLength = (text: string) => new TextEncoder().encode(text).length;

const guideOfBytes = (bytes: number) => {
  const guide = guideWith(sections);
  return guide + 'a'.repeat(bytes - byteLength(guide));
};

describe('agentGuideError', () => {
  it('accepts a correct guide of exactly 4,000 bytes', () => {
    expect(agentGuideError(guideOfBytes(4000))).toBeUndefined();
  });

  it('rejects a guide of 4,001 bytes', () => {
    expect(agentGuideError(guideOfBytes(4001))).toMatch(/4001 bytes.*4000/);
  });

  it('counts bytes, not characters', () => {
    const guide = guideWith(sections) + 'ệ'.repeat(1500);
    expect(guide.length).toBeLessThan(4000);
    expect(agentGuideError(guide)).toMatch(/bytes/);
  });

  it('rejects a missing section', () => {
    const guide = guideWith(sections.filter((name) => name !== 'Limits'));
    expect(agentGuideError(guide)).toMatch(/Limits/);
  });

  it('rejects sections in the wrong order', () => {
    expect(agentGuideError(guideWith([...sections].reverse()))).toMatch(/in this order/);
  });

  it.each(['```', '~~~~'])('ignores a heading inside a %s code block', (fence) => {
    const guide = `${guideWith(sections)}\n${fence}md\n## Heading\n${fence}\n`;
    expect(agentGuideError(guide)).toBeUndefined();
  });

  it('rejects a placeholder', () => {
    expect(agentGuideError(`${guideWith(sections)}[TODO]\n`)).toMatch(/\[TODO\]/);
  });

  it.each(['Retry-After', 'retryAfterSeconds'])('rejects a guide that has %s', (name) => {
    expect(agentGuideError(`${guideWith(sections)}read \`${name}\`\n`)).toMatch(/llms\.txt/);
  });

  it('rejects a guide with no paragraph before "When to use"', () => {
    expect(agentGuideError(guideWith(sections, ''))).toMatch(/When to use/);
  });

  it.each([
    ['two paragraphs', 'One.\n\nTwo.'],
    ['a list', 'One.\n- two'],
    ['a numbered list', 'One.\n1. two'],
    ['a heading', 'One.\n### Two'],
    ['a code fence', 'One.\n```\ntwo\n```'],
    ['401 bytes', 'a'.repeat(401)],
  ])('rejects %s before "When to use"', (_name, summary) => {
    expect(agentGuideError(guideWith(sections, summary))).toMatch(/one paragraph/);
  });

  it('accepts a first paragraph of 400 bytes', () => {
    expect(agentGuideError(guideWith(sections, 'a'.repeat(400)))).toBeUndefined();
  });

  it.each([
    ['no 429 row', 'Text.'],
    ['a 429 row that does not point to /llms.txt', '| 429 | `RATE_LIMITED` | Wait |'],
  ])('rejects an Errors section with %s', (_name, errors) => {
    expect(agentGuideError(guideWith(sections, 'Summary.', errors))).toMatch(/RATE_LIMITED/);
  });

  it('accepts the guide of pnpm new-tool with its placeholders filled in', () => {
    const [generator] = Object.values(
      import.meta.glob<string>('../../scripts/newTool.mjs', {
        eager: true,
        query: '?raw',
        import: 'default',
      }),
    );
    const template = /'docs\/AGENT_GUIDE\.md': `([\s\S]*?)(?<!\\)`,\n/.exec(generator)?.[1] ?? '';
    const guide = template
      .replaceAll('\\`', '`')
      .replaceAll('${title}', 'Title')
      .replaceAll('${slug}', 'slug')
      .replace(/^.*\[TODO\].*$/gm, 'x');

    expect(guide).toMatch(/^# Title\n/);
    expect(template).not.toContain('Do not print it');
    expect(agentGuideError(guide)).toBeUndefined();
  });
});

const tool = (slug: string, guide?: string) => ({
  slug,
  name: { en: `Name of ${slug}` },
  description: { en: `About ${slug}.` },
  vault: 'sample-vault',
  guide,
});

const retryRule = [
  '`429`',
  'Retry-After',
  'retryAfterSeconds',
  '60 seconds',
  '3 times',
  'one after another',
  'how many are left',
];

describe('buildLlmsTxt', () => {
  it('lists only a tool that is in a vault and has a guide', () => {
    const guide = guideWith(sections);
    const hidden = { ...tool('hidden', guide), vault: undefined };
    const text = buildLlmsTxt([tool('with', guide), tool('without'), hidden]);
    expect(text).toContain('## Tools\n\n- [Name of with](/agents/with.md): Summary.\n');
    expect(text).not.toContain('without');
    expect(text).not.toContain('hidden');
  });

  it('takes the line of a tool from the first paragraph of its guide', () => {
    const guide = guideWith(
      sections,
      'Turns a PDF into Markdown.\nUse it when the user has a PDF.',
    );
    const text = buildLlmsTxt([tool('pdf', guide)]);
    expect(text).toContain(
      '\n- [Name of pdf](/agents/pdf.md): Turns a PDF into Markdown. Use it when the user has a PDF.\n',
    );
    expect(text).not.toContain('About pdf.');
  });

  it('gives the rules for every tool before the tools', () => {
    const text = buildLlmsTxt([]);
    const rules = text.slice(text.indexOf('## Rules for every tool'), text.indexOf('## Tools'));
    for (const part of [
      ...retryRule,
      '100 requests per minute',
      'cannot be reached',
      'Never print a whole document',
    ]) {
      expect(rules).toContain(part);
    }
  });

  it('is a valid file with no tools', () => {
    expect(buildLlmsTxt([])).toMatch(
      /^# Goblin Toolbox\n\n> .+\n\n.+\n\n## Rules for every tool\n\n(- .+\n){4}\n## Tools\n$/,
    );
  });
});

const config = Object.values(
  import.meta.glob<{ vaults: { tools: string[] }[] }>('../catalog.config.json', {
    eager: true,
    import: 'default',
  }),
);
const guides = import.meta.glob<string>('../../tools/*/docs/AGENT_GUIDE.md', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const contracts = import.meta.glob<string>('../../tools/*/docs/openapi.yaml', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const skills = import.meta.glob<string>('../../skills/*/SKILL.md', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const guideTests = import.meta.glob('../../tools/*/api/tests/agentGuide.test.ts');
const vaultTools = config.flatMap(({ vaults }) => vaults.flatMap(({ tools }) => tools));

describe('agent guides of tools in a vault', () => {
  it.each(vaultTools)('%s has no broken guide', (slug) => {
    const guide = guides[`../../tools/${slug}/docs/AGENT_GUIDE.md`];
    const error = guide === undefined ? undefined : agentGuideError(guide);
    expect(error, `tools/${slug}/docs/AGENT_GUIDE.md`).toBeUndefined();
  });

  it.each(vaultTools.filter((slug) => guides[`../../tools/${slug}/docs/AGENT_GUIDE.md`]))(
    '%s has a test that sends the guide example to its API',
    (slug) => {
      expect(Object.keys(guideTests)).toContain(`../../tools/${slug}/api/tests/agentGuide.test.ts`);
    },
  );
});

describe('lines of /llms.txt', () => {
  it.each(vaultTools.filter((slug) => guides[`../../tools/${slug}/docs/AGENT_GUIDE.md`]))(
    '%s line has no words about the website UI',
    (slug) => {
      const summary = guideSummary(guides[`../../tools/${slug}/docs/AGENT_GUIDE.md`]);
      expect(summary).not.toMatch(/preview|jump to|download a polished|click/i);
    },
  );
});

describe('rate limit in the docs of tools in a vault', () => {
  it.each(Object.entries({ ...guides, ...skills }))(
    '%s leaves the 429 rule to /llms.txt',
    (_file, text) => {
      for (const rule of [
        /retry-after/i,
        /retryAfterSeconds/i,
        /\b(3|three) times\b/i,
        /100 requests per minute/,
      ]) {
        expect(text).not.toMatch(rule);
      }
    },
  );

  it.each(vaultTools)('%s contract describes the 429 answer', (slug) => {
    const contract = contracts[`../../tools/${slug}/docs/openapi.yaml`] ?? '';
    const answers = contract.match(/^ +["']429["']:.*\n.*$/gm) ?? [];
    const shared = /^ {4}RateLimited:\n((?: {5,}.*\n)+)/m.exec(contract)?.[1] ?? '';

    expect(contract).toMatch(/enum:(\s*\[[^\]]*|(\s*- \w+)*\s*- )\bRATE_LIMITED\b/);
    expect(answers).toHaveLength(contract.match(/^ {4}post:$/gm)?.length ?? 0);
    for (const answer of answers) {
      expect(answer).toMatch(/\$ref: ["']#\/components\/responses\/RateLimited["']/);
    }
    for (const name of ['RATE_LIMITED', 'Retry-After', 'retryAfterSeconds']) {
      expect(shared).toContain(name);
    }
  });
});

describe('tool slugs', () => {
  const manifests = import.meta.glob<{ slug: string; name: { en: string } }>(
    '../../tools/*/manifest.json',
    { eager: true, import: 'default' },
  );

  it.each(Object.values(manifests))('$slug is the title in lower case', ({ slug, name }) => {
    expect(slug, "step 1 of the skill builds the slug from the tool's title").toBe(
      name.en.toLowerCase().replaceAll(' ', '-'),
    );
  });
});

const toolNames = Object.values(
  import.meta.glob<{ en: string }>('../../tools/*/manifest.json', { eager: true, import: 'name' }),
).map(({ en }) => en);

describe('shared skill', () => {
  const skill = skills['../../skills/goblin-toolbox/SKILL.md'] ?? '';
  const description = /^description: (.*)$/m.exec(skill)?.[1] ?? '';

  it('starts by the name of the site and names no single tool', () => {
    for (const name of ['Goblin Toolbox', 'Goblin Box', 'goblin-toolbox.vercel.app']) {
      expect(description).toContain(name);
    }
    expect(toolNames).toHaveLength(7);
    for (const name of toolNames) expect(description).not.toContain(name);
  });

  it('points to the script and keeps the rules for sending content', () => {
    for (const text of [
      'scripts/goblin.sh',
      'only to goblin-toolbox.vercel.app',
      'ask first',
      'cannot be reached',
    ]) {
      expect(skill).toContain(text);
    }
  });
});
