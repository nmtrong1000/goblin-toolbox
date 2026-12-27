/* The last line `2 / 3` of a page is the page number that our Markdown to PDF tool prints. */
import { extractPagesMarkdownAsync } from '@firecrawl/pdf-inspector';

export async function pdfToMarkdown(body: Buffer) {
  const { pages } = await extractPagesMarkdownAsync(body);
  return pages
    .map(({ page, markdown }) => {
      const lines = markdown.trim().split('\n');
      if (lines.at(-1) === `${page + 1} / ${pages.length}`) lines.pop();
      return lines.join('\n').trim();
    })
    .filter(Boolean)
    .join('\n\n');
}
