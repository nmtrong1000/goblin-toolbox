/* Goes inside an SVG whose units are the CSS pixels of the page. Half-typed numbers count as 0. */
import type { FormValues } from '#/lib/form.ts';

export function AreaBox({ values }: { values: FormValues }) {
  const size = (text: string) => Math.max(0, Number(text) || 0);

  return (
    <rect
      className="screenshot-mark screenshot-mark-area"
      height={size(values.clipHeight)}
      width={size(values.clipWidth)}
      x={size(values.x)}
      y={size(values.y)}
    />
  );
}
