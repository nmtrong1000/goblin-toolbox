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
const maxBytes = 6000;
const placeholder = '[TODO]';

export type IndexedTool = {
  slug: string;
  name: { en: string };
  description: { en: string };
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

export function agentGuideError(guide: string): string | undefined {
  const bytes = new TextEncoder().encode(guide).length;
  if (bytes > maxBytes) return `guide is ${bytes} bytes, the maximum is ${maxBytes}`;
  const headings = sectionHeadings(guide);
  if (headings.join('\n') !== sections.join('\n')) {
    return (
      `"##" headings must be, in this order: ${sections.join(', ')}; ` +
      `found: ${headings.join(', ') || 'none'}`
    );
  }
  if (guide.includes(placeholder)) return `guide still has a ${placeholder} placeholder`;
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
    '## Tools',
  ];
  const listed = tools.filter((tool) => tool.vault && tool.guide !== undefined);
  if (listed.length) lines.push('');
  for (const { slug, name, description } of listed) {
    lines.push(`- [${name.en}](/agents/${slug}.md): ${description.en}`);
  }
  return `${lines.join('\n')}\n`;
}
