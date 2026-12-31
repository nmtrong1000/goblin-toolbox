/** The offset where a line starts. Lines are counted from 1 and end with "\n". */
export function lineOffset(text: string, line: number) {
  let offset = 0;
  for (let current = 1; current < line; current += 1) {
    const end = text.indexOf('\n', offset);
    if (end === -1) break;
    offset = end + 1;
  }
  return offset;
}
