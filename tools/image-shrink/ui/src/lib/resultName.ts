const extensions: Record<string, RegExp> = {
  'image/jpeg': /^jpe?g$/i,
  'image/png': /^png$/i,
  'image/webp': /^webp$/i,
};

export function resultName(name: string, contentType: string): string {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot + 1) : '';
  const fits = extensions[contentType]?.test(extension);
  const fallback = contentType === 'image/jpeg' ? 'jpg' : contentType.replace('image/', '');
  return `${base}-small.${fits ? extension : fallback}`;
}
