import type { FormValues } from '#/lib/form.ts';

const captured = {
  screen: { x: 1, y: 1, width: 30, height: 19 },
  fullPage: { x: 1, y: 1, width: 30, height: 42 },
  section: { x: 5, y: 22, width: 22, height: 9 },
  area: { x: 11, y: 12, width: 16, height: 18, strokeDasharray: '3 2' },
};

export function TargetPicture({ target }: { target: FormValues['target'] }) {
  return (
    <svg
      aria-hidden="true"
      className="screenshot-picture"
      height="44"
      viewBox="0 0 32 44"
      width="32"
    >
      <rect className="screenshot-picture-page" height="42" rx="2" width="30" x="1" y="1" />
      <path className="screenshot-picture-line" d="M5 6h9M5 12h22M5 16h16M5 36h22M5 40h12" />
      <rect className="screenshot-picture-block" height="9" width="22" x="5" y="22" />
      <rect className="screenshot-mark" rx="1" {...captured[target]} />
    </svg>
  );
}
