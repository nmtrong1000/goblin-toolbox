import { describe, expect, it } from 'vitest';
import { agentGuideError, buildLlmsTxt } from '#/catalog/agentGuideRules.ts';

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

const guideWith = (names: string[]) => names.map((name) => `## ${name}\n\nText.\n`).join('\n');

const byteLength = (text: string) => new TextEncoder().encode(text).length;

const guideOfBytes = (bytes: number) => {
  const guide = guideWith(sections);
  return guide + 'a'.repeat(bytes - byteLength(guide));
};

describe('agentGuideError', () => {
  it('accepts a correct guide of exactly 6,000 bytes', () => {
    expect(agentGuideError(guideOfBytes(6000))).toBeUndefined();
  });

  it('rejects a guide of 6,001 bytes', () => {
    expect(agentGuideError(guideOfBytes(6001))).toMatch(/6001 bytes/);
  });

  it('counts bytes, not characters', () => {
    const guide = guideWith(sections) + 'ệ'.repeat(2000);
    expect(guide.length).toBeLessThan(6000);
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
});

const tool = (slug: string, guide?: string) => ({
  slug,
  name: { en: `Name of ${slug}` },
  description: { en: `About ${slug}.` },
  vault: 'sample-vault',
  guide,
});

describe('buildLlmsTxt', () => {
  it('lists only a tool that is in a vault and has a guide', () => {
    const hidden = { ...tool('hidden', 'text'), vault: undefined };
    const text = buildLlmsTxt([tool('with', 'text'), tool('without'), hidden]);
    expect(text).toContain('## Tools\n\n- [Name of with](/agents/with.md): About with.\n');
    expect(text).not.toContain('without');
    expect(text).not.toContain('hidden');
  });

  it('is a valid file with no tools', () => {
    expect(buildLlmsTxt([])).toMatch(/^# Goblin Toolbox\n\n> .+\n\n.+\n\n## Tools\n$/);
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

const retryRule = [
  '`429`',
  'Retry-After',
  'retryAfterSeconds',
  '60 seconds',
  '3 times',
  'one after another',
  'how many are left',
];

describe('rate limit in the docs of tools in a vault', () => {
  it.each(Object.entries(skills))('%s says what to do on 429', (_file, skill) => {
    for (const text of retryRule) expect(skill).toContain(text);
  });

  it.each(vaultTools.filter((slug) => guides[`../../tools/${slug}/docs/AGENT_GUIDE.md`]))(
    '%s guide says what to do on 429',
    (slug) => {
      const guide = guides[`../../tools/${slug}/docs/AGENT_GUIDE.md`];
      const errors = /^## Errors$([\s\S]*?)(?=^## )/m.exec(guide)?.[1] ?? '';

      for (const text of ['RATE_LIMITED', ...retryRule]) expect(errors).toContain(text);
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
