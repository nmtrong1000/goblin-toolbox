/*
 * Also imported by scripts/buildAgentGuides.mjs through Node's type stripping, so this file must keep
 * to erasable TypeScript syntax (no enums, namespaces or parameter properties).
 */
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
const maxBytes = 4000;
const maxSummaryBytes = 400;
const placeholder = '[TODO]';
const sharedRuleNames = ['Retry-After', 'retryAfterSeconds'];
const sharedRules = [
  'On `429`, read `Retry-After` (`retryAfterSeconds` in the body is the same number), wait that many seconds (60 seconds when there is neither), then send the same request again, at most 3 times per request. For many requests, send them one after another, not at the same time. When it still fails, stop and tell the user how many items are done and how many are left.',
  'The rate limit is 100 requests per minute from one IP address, shared by all tools.',
  'If the site cannot be reached or network access is blocked, stop and tell the user. Do not create the result in another way.',
  'Save requests and responses to files. Never print a whole document or result in the chat.',
];

export type IndexedTool = {
  slug: string;
  name: { en: string };
  vault?: string;
  guide?: string;
};

function sectionHeadings(guide: string): string[] {
  const headings: string[] = [];
  let openFence: string | undefined;
  for (const line of guide.split(/\r?\n/)) {
    const [, fence, rest] = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (openFence) {
      if (fence?.startsWith(openFence) && !rest?.trim()) openFence = undefined;
    } else if (fence) {
      openFence = fence;
    } else if (line.startsWith('## ')) {
      headings.push(line.slice(3).trim());
    }
  }
  return headings;
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;

function introLines(guide: string): string[] {
  const [, text = ''] = /^# [^\n]*\n([\s\S]*?)^## When to use/m.exec(guide) ?? [];
  return text.trim().split(/\r?\n/);
}

export function guideSummary(guide: string): string {
  return introLines(guide)
    .map((line) => line.trim())
    .join(' ');
}

export function agentGuideError(guide: string): string | undefined {
  const bytes = byteLength(guide);
  if (bytes > maxBytes) return `guide is ${bytes} bytes, the maximum is ${maxBytes}`;
  const headings = sectionHeadings(guide);
  if (headings.join('\n') !== sections.join('\n')) {
    return (
      `"##" headings must be, in this order: ${sections.join(', ')}; ` +
      `found: ${headings.join(', ') || 'none'}`
    );
  }
  if (guide.includes(placeholder)) return `guide still has a ${placeholder} placeholder`;
  if (!guideSummary(guide)) {
    return 'guide needs a paragraph between the "# Title" line and "## When to use"';
  }
  const isNotProse = (line: string) => /^\s*($|[-*+#]|\d+[.)]\s|```|~~~)/.test(line);
  if (introLines(guide).some(isNotProse) || byteLength(guideSummary(guide)) > maxSummaryBytes) {
    return `the text before "## When to use" must be one paragraph of at most ${maxSummaryBytes} bytes`;
  }
  const [, errors = ''] = /^## Errors\r?$([\s\S]*?)^## /m.exec(guide) ?? [];
  if (!errors.includes('RATE_LIMITED') || !errors.includes('/llms.txt')) {
    return 'the "## Errors" section needs a `RATE_LIMITED` row that points to /llms.txt';
  }
  const shared = sharedRuleNames.find((name) => guide.includes(name));
  if (shared) return `guide has "${shared}": the 429 rule is written only in /llms.txt`;
  return undefined;
}

export function buildLlmsTxt(tools: IndexedTool[]): string {
  const lines = [
    '# Goblin Toolbox',
    '',
    '> Free web tools with HTTP APIs that AI agents can call. No login.',
    '',
    "Read a tool's guide before you call its API.",
    '',
    '## Rules for every tool',
    '',
    ...sharedRules.map((rule) => `- ${rule}`),
    '',
    '## Tools',
  ];
  const listed = tools.filter((tool) => tool.vault && tool.guide !== undefined);
  if (listed.length) lines.push('');
  for (const { slug, name, guide = '' } of listed) {
    lines.push(`- [${name.en}](/agents/${slug}.md): ${guideSummary(guide)}`);
  }
  return `${lines.join('\n')}\n`;
}
