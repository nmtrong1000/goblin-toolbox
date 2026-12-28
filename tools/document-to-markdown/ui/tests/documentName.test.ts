import { describe, expect, it } from 'vitest';
import { kindFromName, markdownName } from '#/lib/documentName.ts';

describe('kindFromName', () => {
  it.each([
    ['report.pdf', 'pdf'],
    ['report.docx', 'docx'],
    ['page.html', 'html'],
    ['page.htm', 'html'],
    ['REPORT.PDF', 'pdf'],
    ['x.HTML', 'html'],
    ['a.b.Docx', 'docx'],
  ])('reads %s as %s', (name, kind) => {
    expect(kindFromName(name)).toBe(kind);
  });

  it.each(['notes.txt', 'old.doc', 'pdf', 'report.pdf.zip', 'a.constructor', ''])(
    'does not know %s',
    (name) => {
      expect(kindFromName(name)).toBeUndefined();
    },
  );
});

describe('markdownName', () => {
  it.each([
    ['report.docx', 'report.md'],
    ['a.b.pdf', 'a.b.md'],
    ['x.HTML', 'x.md'],
    ['Báo cáo quý 4.docx', 'Báo cáo quý 4.md'],
  ])('turns %s into %s', (name, expected) => {
    expect(markdownName(name)).toBe(expected);
  });
});
