import mammoth from 'mammoth';
import { htmlToMarkdown } from '#/integrations/html.ts';

const codeStyles = ['HTML Preformatted', 'Preformatted Text', 'Source Code'];

export async function docxToMarkdown(body: Buffer) {
  const { value } = await mammoth.convertToHtml(
    { buffer: body },
    {
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        ...codeStyles.map((name) => `p[style-name='${name}'] => pre:separator('\\n')`),
      ],
    },
  );
  return htmlToMarkdown(value);
}
