/*
 * The body that is one byte too large is only announced, not sent: the server answers before it
 * reads the body, and a client that is still sending can then fail with EPIPE.
 */
import { readFile } from 'node:fs/promises';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  documentContentTypes,
  maxDocumentBytes,
} from '@goblin/tool-document-to-markdown-shared/document';
import app from '#/index.ts';

const { pdf, docx, html } = documentContentTypes;
const fixture = (name: string) => readFile(new URL(`fixtures/${name}`, import.meta.url));
const report = unzipSync(await fixture('report.docx'));

function convert(body: Buffer | string, contentType: string) {
  return request(app)
    .post('/api/tools/document-to-markdown')
    .set('content-type', contentType)
    .serialize((value) => value)
    .send(Buffer.from(body));
}

async function markdownOf(body: Buffer | string, contentType: string) {
  const response = await convert(body, contentType);
  expect(response.status, response.text).toBe(200);
  return response.text;
}

function docxWith(bodyXml: string) {
  const document = strFromU8(report['word/document.xml']!).replace(
    /<w:body>.*<\/w:body>/s,
    `<w:body>${bodyXml}</w:body>`,
  );
  return Buffer.from(zipSync({ ...report, 'word/document.xml': strToU8(document) }));
}

const paragraph = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const wordCell = (content: string, properties = '') =>
  `<w:tc><w:tcPr>${properties}</w:tcPr>${content}</w:tc>`;
const wordTable = (...rows: string[]) =>
  `<w:tbl>${rows.map((row) => `<w:tr>${row}</w:tr>`).join('')}</w:tbl>`;

function pdfWith(pages: string[]) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ...pages.flatMap((content, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ]),
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(
    `${file}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${file.length}\n%%EOF\n`,
    'latin1',
  );
}

const textPage = (text: string) => `BT /F1 12 Tf 50 300 Td (${text}) Tj ET`;
const imagePage = 'q 200 0 0 200 50 50 cm BI /W 1 /H 1 /BPC 8 /CS /G /F /AHx ID 80> EI Q';

describe('DOCX', () => {
  it.each(['report.docx', 'report-noheader.docx'])(
    'keeps headings, lists, links and tables of %s',
    async (name) => {
      expect(await markdownOf(await fixture(name), docx)).toBe(
        [
          '# Báo cáo quý 4',
          '## Chi tiết công việc',
          '1.  Mục một\n2.  Mục hai\n    -   Mục con\n3.  Mục ba',
          'Xem tại [Goblin](https://example.com) với chữ **đậm** và chữ *nghiêng*.',
          '| Khu vực | Doanh thu | Tăng trưởng |\n| --- | --- | --- |\n| Miền Bắc | 120 tỷ | 8% |\n| Miền Nam | 210 tỷ | 12% |',
        ].join('\n\n'),
      );
    },
  );

  it('keeps every cell in its column when cells are merged', async () => {
    const span = '<w:gridSpan w:val="2"/>';
    const table = wordTable(
      wordCell(paragraph('Khu vực'), '<w:vMerge w:val="restart"/>') +
        wordCell(paragraph('Doanh thu'), span),
      wordCell(paragraph(''), '<w:vMerge/>') +
        wordCell(paragraph('Q3')) +
        wordCell(paragraph('Q4')),
      wordCell(paragraph('Bắc')) + wordCell(paragraph('1')) + wordCell(paragraph('2')),
    );

    expect(await markdownOf(docxWith(table), docx)).toBe(
      '| Khu vực | Doanh thu |  |\n| --- | --- | --- |\n|  | Q3 | Q4 |\n| Bắc | 1 | 2 |',
    );
  });

  it('makes a paragraph with the style Title the first heading', async () => {
    const title = '<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Tên</w:t></w:r></w:p>';

    expect(await markdownOf(docxWith(title), docx)).toBe('# Tên');
  });

  it('writes a nested table as its own table and keeps the text around it apart', async () => {
    const inner = wordTable(
      wordCell(paragraph('A')) + wordCell(paragraph('B')),
      wordCell(paragraph('1')) + wordCell(paragraph('2')),
    );
    const outer = wordTable(wordCell(paragraph('Left')) + wordCell(inner + paragraph('Right')));

    expect(await markdownOf(docxWith(outer), docx)).toBe(
      'Left\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\nRight',
    );
  });

  it('keeps the lines of a preformatted paragraph style as one code block', async () => {
    const styles = strFromU8(report['word/styles.xml']!).replace(
      '</w:styles>',
      '<w:style w:type="paragraph" w:styleId="Pre"><w:name w:val="HTML Preformatted"/></w:style></w:styles>',
    );
    const line = (text: string) =>
      `<w:p><w:pPr><w:pStyle w:val="Pre"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
    const parts = unzipSync(docxWith(line('if (a) {') + line('  b_c();') + line('}')));
    const file = Buffer.from(zipSync({ ...parts, 'word/styles.xml': strToU8(styles) }));

    expect(await markdownOf(file, docx)).toBe('```\nif (a) {\n  b_c();\n}\n```');
  });

  it('leaves only the alternative text of an image', async () => {
    const image = (await fixture('scanned.pdf')).subarray(0, 100);
    const drawing =
      '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:docPr id="1" name="p" descr="Sơ đồ luồng"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="rImg" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
    const parts = unzipSync(docxWith(drawing));
    const relations = strFromU8(parts['word/_rels/document.xml.rels']!).replace(
      '</Relationships>',
      '<Relationship Id="rImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/a.png"/></Relationships>',
    );
    const file = zipSync({
      ...parts,
      'word/_rels/document.xml.rels': strToU8(relations),
      'word/media/a.png': image,
    });

    expect(await markdownOf(Buffer.from(file), docx)).toBe('Sơ đồ luồng');
  });
});

describe('HTML', () => {
  it('keeps the article of page.html and nothing else', async () => {
    const markdown = await markdownOf(await fixture('page.html'), html);

    expect(markdown).toBe(
      [
        '# Báo cáo quý 4',
        'Đoạn văn có chữ **đậm**, chữ *nghiêng* và một [liên kết](https://example.com).',
        '```js\nconst a = 1;\nconst b = 2;\nconsole.log(a + b);\n```',
        'Diagram of the flow',
        '-   Mục một\n    -   Mục con\n-   Mục hai',
        '| Khu vực | Doanh thu |\n| --- | --- |\n| Miền Bắc | 120 tỷ |\n| Miền Nam | 210 tỷ |',
      ].join('\n\n'),
    );
  });

  it.each([
    [
      'hidden blocks inside kept blocks',
      '<h2><span hidden>a</span>B</h2><p hidden><img alt="c"></p>',
      '## B',
    ],
    ['code without a code element', '<pre>a_b\n  c<br>d</pre>', '```\na_b\n  c\nd\n```'],
    [
      'a list placed directly in a list',
      '<ul><li>a</li><ol><li>b</li></ol><li>c</li></ul>',
      '-   a\n    1.  b\n-   c',
    ],
    [
      'a table without header cells',
      '<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>x || y</td></tr></table>',
      '| a | b |\n| --- | --- |\n| 1 | x \\|\\| y |',
    ],
    [
      'a list in a table cell',
      '<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td><ul><li>x</li><li>y</li></ul><script>z</script></td></tr></table>',
      '| a | b |\n| --- | --- |\n| 1 | -   x<br>-   y |',
    ],
    [
      'links that hold only an image',
      '<p>a <a href="/x"><img src="x.png"></a><a href="/y"><img alt="Logo"></a></p>',
      'a [Logo](/y)',
    ],
    [
      'a link around blocks',
      '<a href="/x"><div></div><div><h2>Card</h2><p>text</p></div></a>',
      '## [Card](/x)\n\ntext',
    ],
    [
      'text that looks like a tag',
      '<p>&lt;script&gt;a&lt;/script&gt; 1 &lt; 2 <code>&lt;b&gt;</code></p>',
      '\\<script>a\\</script> 1 < 2 `<b>`',
    ],
    [
      'a page inside a form',
      '<form><h1>T</h1><p>text</p><label>Name</label><input value="v"><select><option>o</option></select><textarea>t</textarea><button>Send</button></form>',
      '# T\n\ntext',
    ],
    ['a tag split over two elements', '<p>&lt;<span>b</span>&gt; 1 &lt; 2</p>', '\\<b\\> 1 < 2'],
    ['italic inside a word', '<p>pre<i>fix</i>ed</p>', 'pre*fix*ed'],
    [
      'a layout table',
      '<table><tr><td>menu</td><td><h1>T</h1><pre>x</pre></td></tr></table>',
      'menu\n\n# T\n\n```\nx\n```',
    ],
  ])('converts %s', async (_case, body, expected) => {
    expect(await markdownOf(body, html)).toBe(expected);
  });

  it.each([
    ['the header', 'text/html; charset=windows-1252', '<p>caf\xe9</p>', 'café'],
    ['a meta charset', html, '<meta charset="windows-1252"><p>caf\xe9</p>', 'café'],
    [
      'a meta http-equiv',
      html,
      '<meta http-equiv="Content-Type" content="text/html; charset=windows-1258"><p>\xd0\xe0 N\xe0ng</p>',
      'Đà Nàng',
    ],
    ['a byte order mark', html, '\xff\xfe<\0p\0>\0\xc7\x1e<\0/\0p\0>\0', 'ệ'],
    ['UTF-8 for an unknown name', 'text/html; charset=nope', '<p>\xc3\xa9</p>', 'é'],
    ['UTF-8 when nothing says it', 'TEXT/HTML', '<p>\xc3\xa9</p>', 'é'],
  ])('reads the character set from %s', async (_case, contentType, bytes, expected) => {
    expect(await markdownOf(Buffer.from(bytes, 'latin1'), contentType)).toBe(expected);
  });
});

describe('PDF', () => {
  it('returns every Vietnamese paragraph in order, without page numbers', async () => {
    const source = await fixture('vietnamese.md');
    const paragraphs = source.toString('utf8').match(/^Đoạn \d+: .*$/gm) ?? [];
    const markdown = await markdownOf(await fixture('vietnamese.pdf'), pdf);
    const flat = markdown.replace(/\s+/g, ' ');
    const positions = paragraphs.map((text) => flat.indexOf(text.replace(/\s+/g, ' ')));

    expect(paragraphs.length).toBeGreaterThan(9);
    expect(positions).not.toContain(-1);
    for (const text of ['Sửa lỗi đăng nhập', 'Miền Trung', '210 tỷ']) expect(flat).toContain(text);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(markdown).not.toMatch(/^\s*\d+ \/ \d+\s*$/m);
  });

  it.each(['two-col.pdf', 'two-col-abs.pdf', 'two-col-rows.pdf'])(
    'reads the left column of %s before the right one',
    async (name) => {
      const markdown = await markdownOf(await fixture(name), pdf);
      const mixed = markdown
        .split('\n')
        .filter((line) => /LEFT\d/.test(line) && /RIGHT\d/.test(line));

      expect(markdown).toContain('end of left');
      expect(markdown.indexOf('end of left')).toBeLessThan(markdown.indexOf('start of right'));
      expect(mixed).toEqual([]);
    },
  );

  it('returns the text pages when another page is a scan, and keeps other fractions', async () => {
    const file = pdfWith([textPage('Readable words'), imagePage, textPage('1 / 3')]);

    const markdown = await markdownOf(file, pdf);

    expect(markdown.replace(/^#+ /gm, '')).toBe('Readable words\n\n1 / 3');
  });
});

describe('answers', () => {
  it('refuses Markdown that is larger than a response can be', async () => {
    const response = await convert('*'.repeat(2_300_000), html);

    expect([response.status, response.body.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
  });

  it('sends Markdown as UTF-8 text that is not cached', async () => {
    const response = await convert('<p>ệ</p>', 'Text/HTML; Charset="UTF-8"');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('text/markdown; charset=utf-8');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).toBe('ệ');
  });

  it.each([
    ['a scan', () => fixture('scanned.pdf'), pdf, 422, 'NO_TEXT_FOUND'],
    [
      'HTML with only a script',
      () => '<h1><script>a()</script></h1><hr>',
      html,
      422,
      'NO_TEXT_FOUND',
    ],
    ['a DOCX without text', () => docxWith(paragraph('')), docx, 422, 'NO_TEXT_FOUND'],
    ['a PDF with a password', () => fixture('locked.pdf'), pdf, 400, 'INVALID_DOCUMENT'],
    ['a broken PDF', () => 'not a pdf', pdf, 400, 'INVALID_DOCUMENT'],
    [
      'a zip sent as DOCX',
      () => Buffer.from(zipSync({ 'a.txt': strToU8('a') })),
      docx,
      400,
      'INVALID_DOCUMENT',
    ],
    [
      'a DOCX with a password (an OLE file)',
      () => Buffer.from('d0cf11e0a1b11ae1'.padEnd(2048, '0'), 'hex'),
      docx,
      400,
      'INVALID_DOCUMENT',
    ],
    ['an empty body', () => '', html, 400, 'INVALID_DOCUMENT'],
    ['an image', () => 'png', 'image/png', 415, 'UNSUPPORTED_TYPE'],
    ['a malformed content type', () => 'x', 'pdf', 415, 'UNSUPPORTED_TYPE'],
  ])('answers %s with an error', async (_case, body, contentType, status, code) => {
    const response = await convert(await body(), contentType);

    expect([response.status, response.body.code]).toEqual([status, code]);
    expect(Object.keys(response.body)).toEqual(['code', 'message']);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('names the accepted types when the content type is missing', async () => {
    const response = await request(app).post('/api/tools/document-to-markdown');

    expect([response.status, response.body.code]).toEqual([415, 'UNSUPPORTED_TYPE']);
    for (const type of [pdf, docx, html]) expect(response.body.message).toContain(type);
  });

  it('accepts a file of the largest size and refuses one more byte', async () => {
    const file = '<p>ok</p><!--'.padEnd(maxDocumentBytes - 3, 'x').concat('-->');
    const largest = await convert(file, html);
    const larger = await convert('x', html).set('content-length', String(maxDocumentBytes + 1));

    expect([largest.status, largest.text]).toEqual([200, 'ok']);
    expect([larger.status, larger.body.code]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
  });
});
