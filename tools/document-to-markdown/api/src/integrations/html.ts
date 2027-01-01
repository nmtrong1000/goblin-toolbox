/// <reference lib="dom" />
/*
 * turndown brings its own HTML parser but does not export it, so createDocument() takes the
 * document from a first small conversion.
 *
 * Its querySelectorAll() can return a live list without an iterator; find() makes an array of it.
 *
 * Tables have their own rules instead of the ones of the gfm plugin. The plugin writes a table with
 * a list as raw HTML with its scripts and images, joins the words of neighbour cells around a
 * nested table, writes `||` as `|`, and writes a wrong divider row for merged cells.
 * toGrid() puts the rows directly under <table>, which an HTML parser never does. The rules use
 * that to know a grid; every other table is written as plain blocks.
 *
 * Markdown cannot link blocks, so moveLinkInside() gives the link to the first heading or paragraph inside.
 */
import { strikethrough, taskListItems } from '@joplin/turndown-plugin-gfm';
import TurndownService from 'turndown';

const removedElements =
  'meta, link, script, style, noscript, template, title, nav, [hidden], form button, form label, form select, form textarea';
const listsOutsideItems = 'ul > ul, ul > ol, ol > ul, ol > ol';
const blocksNoCellCanHold = 'table, pre, h1, h2, h3, h4, h5, h6';
const headingOrText = 'h1, h2, h3, h4, h5, h6, p, div';
const blocks = `${headingOrText}, ul, ol, table, pre, blockquote`;
const maxColumnSpan = 1000;

const find = (root: Element, selector: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(selector));

const isGridRow = (node: Node | null) =>
  node?.nodeName === 'TR' && node.parentNode?.nodeName === 'TABLE';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
})
  .use([strikethrough, taskListItems])
  .addRule('gridCell', {
    filter: (node) => isGridRow(node.parentNode),
    replacement: (content) =>
      ` ${content
        .trim()
        .replaceAll('|', '\\|')
        .replace(/\s*\n\s*/g, '<br>')} |`,
  })
  .addRule('gridRow', {
    filter: (node) => isGridRow(node),
    replacement: (content, row) =>
      `\n|${content}${row.previousSibling ? '' : `\n|${' --- |'.repeat(row.childNodes.length)}`}`,
  });

const escapeMarkdown = turndown.escape.bind(turndown);
turndown.escape = (text) => escapeMarkdown(text).replace(/<(?=[a-z/!?]|$)/gi, '\\<');

export function htmlFileToMarkdown(body: Buffer, charset: string | null) {
  return htmlToMarkdown(decode(body, charset ?? declaredCharset(body)));
}

export function htmlToMarkdown(html: string) {
  const document = createDocument();
  const root = document.createElement('div');
  root.innerHTML = html;
  removeUnwanted(root);
  for (const image of find(root, 'img')) {
    image.replaceWith((image.getAttribute('alt') ?? '').replace(/\s+/g, ' '));
  }
  for (const link of find(root, 'a')) {
    if (!link.textContent?.trim()) link.remove();
    else if (link.querySelector(blocks)) moveLinkInside(link);
  }
  for (const block of find(root, 'pre')) toCodeBlock(block);
  for (const list of find(root, listsOutsideItems)) {
    if (list.previousElementSibling?.nodeName === 'LI')
      list.previousElementSibling.appendChild(list);
  }
  for (const table of find(root, 'table')) {
    const isLayout =
      table.querySelector(blocksNoCellCanHold) || table.querySelectorAll('td, th').length < 2;
    if (!isLayout) toGrid(table);
  }
  return root.textContent?.trim() ? turndown.turndown(root) : '';
}

function declaredCharset(body: Buffer) {
  if (body[0] === 0xff && body[1] === 0xfe) return 'utf-16le';
  if (body[0] === 0xfe && body[1] === 0xff) return 'utf-16be';
  if (body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf) return 'utf-8';
  const start = body.toString('latin1', 0, 1024);
  return /<meta\s[^>]*charset\s*=\s*["']?\s*([\w:-]+)/i.exec(start)?.[1] ?? 'utf-8';
}

function decode(body: Buffer, charset: string) {
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

function createDocument() {
  const documents: Document[] = [];
  new TurndownService()
    .addRule('document', {
      filter: (node) => documents.push(node.ownerDocument) > 0,
      replacement: () => '',
    })
    .turndown('<p>-</p>');
  return documents[0];
}

function removeUnwanted(root: HTMLElement) {
  for (const element of find(root, removedElements)) element.remove();
  for (const element of find(root, '[style]')) {
    if (/display\s*:\s*none/i.test(element.getAttribute('style') ?? '')) element.remove();
  }
}

function moveLinkInside(link: HTMLElement) {
  const target = find(link, headingOrText).find(
    (block) => block.textContent?.trim() && !block.querySelector(blocks),
  );
  if (target) {
    const inner = link.cloneNode(false);
    while (target.firstChild) inner.appendChild(target.firstChild);
    target.appendChild(inner);
  }
  link.replaceWith(...Array.from(link.childNodes));
}

function toCodeBlock(block: HTMLElement) {
  for (const lineBreak of find(block, 'br')) lineBreak.replaceWith('\n');
  const code = block.ownerDocument.createElement('code');
  code.className = block.querySelector('code')?.className || block.className;
  code.textContent = block.textContent;
  block.textContent = '';
  block.appendChild(code);
}

function toGrid(table: HTMLElement) {
  const document = table.ownerDocument;
  const blankCell = () => document.createElement('td');
  const rows = find(table, 'tr').filter((row) => row.children.length > 0);
  const rowsStillCovered: number[] = [];
  const grid = rows.map((row, index) => {
    const cells: Element[] = [];
    const addCoveredCells = () => {
      while (rowsStillCovered[cells.length] > 0) {
        rowsStillCovered[cells.length] -= 1;
        cells.push(blankCell());
      }
    };
    for (const cell of Array.from(row.children)) {
      addCoveredCells();
      const columns = spanOf(cell, 'colspan', maxColumnSpan);
      const rowsBelow = spanOf(cell, 'rowspan', rows.length - index) - 1;
      for (let column = 0; column < columns; column += 1) {
        rowsStillCovered[cells.length] = rowsBelow;
        cells.push(column === 0 ? cell : blankCell());
      }
    }
    addCoveredCells();
    return cells;
  });
  const width = grid.reduce((widest, cells) => Math.max(widest, cells.length), 0);

  const caption = table.querySelector('caption');
  if (caption) {
    const title = document.createElement('p');
    title.textContent = caption.textContent;
    table.before(title);
  }
  table.textContent = '';
  for (const cells of grid) {
    const row = document.createElement('tr');
    for (let column = 0; column < width; column += 1) row.appendChild(cells[column] ?? blankCell());
    table.appendChild(row);
  }
}

function spanOf(cell: Element, name: 'colspan' | 'rowspan', limit: number) {
  const span = Number.parseInt(cell.getAttribute(name) ?? '', 10);
  return span > 0 ? Math.min(span, limit) : 1;
}
