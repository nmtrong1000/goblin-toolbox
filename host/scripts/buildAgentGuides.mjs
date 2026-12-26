/*
 * Publishes every tools/<slug>/docs/AGENT_GUIDE.md as host/public/agents/<slug>.md and writes the
 * index host/public/llms.txt. Run by the Host's dev and build scripts after buildCatalog.mjs, whose
 * catalog.json limits this to tools in a vault. The output is generated and gitignored. A tool without
 * a guide is skipped; a guide that breaks the rules in agentGuideRules.ts fails the build.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { agentGuideError, buildLlmsTxt } from '#/catalog/agentGuideRules.ts';

const hostDir = path.resolve(import.meta.dirname, '..');
const toolsDir = path.resolve(hostDir, '../tools');
const outputDir = path.join(hostDir, 'public/agents');
const catalog = JSON.parse(await readFile(path.join(hostDir, 'public/catalog.json'), 'utf8'));

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const guides = new Map();
for (const tool of catalog.tools) {
  const file = path.join(toolsDir, tool.slug, 'docs/AGENT_GUIDE.md');
  if (!existsSync(file)) continue;
  const guide = await readFile(file, 'utf8');
  const error = agentGuideError(guide);
  if (error) throw new Error(`Tool "${tool.slug}" (${file}): ${error}`);
  await writeFile(path.join(outputDir, `${tool.slug}.md`), guide);
  guides.set(tool.slug, guide);
}
await writeFile(
  path.join(hostDir, 'public/llms.txt'),
  buildLlmsTxt(catalog.tools.map((tool) => ({ ...tool, guide: guides.get(tool.slug) }))),
);

process.stdout.write(`llms.txt: ${guides.size} agent guide(s): ${[...guides.keys()].join(', ')}\n`);
