/*
 * A drawing of a web page on the chosen screen, with the part that will be captured marked, or the
 * progress of the capture. The frame has the same size for every choice; an arrow says that a full page goes on below.
 */
import { AreaBox } from '#/components/AreaBox.tsx';
import { CaptureProgress } from '#/components/CaptureProgress.tsx';
import type { Shot } from '#/hooks/useCapture.ts';
import type { FormValues } from '#/lib/form.ts';
import type { Screen } from '#/lib/screen.ts';

type PagePreviewProps = { screen: Screen; values: FormValues; busy: boolean; shot?: Shot };

export function PagePreview({ screen, values, busy, shot }: PagePreviewProps) {
  const { width, height } = screen;
  const target = busy ? undefined : values.target;
  const unit = Math.min(width / 16, height / 14);
  const inner = width - unit * 2;
  const blocks = [];
  for (let top = unit * 9; top < height; top += unit * 5) blocks.push(top);

  return (
    <div className="screenshot-preview">
      <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} width="100%">
        <rect className="screenshot-drawn-page" height={height} width={width} />
        <g className="screenshot-drawn-block">
          <rect height={unit * 1.5} width={width} />
          <rect height={unit} width={inner * 0.7} x={unit} y={unit * 2.6} />
          <rect height={unit * 3.5} width={inner} x={unit} y={unit * 4.5} />
          {blocks.map((top) => (
            <g key={top}>
              <rect height={unit * 0.5} width={inner} x={unit} y={top} />
              <rect height={unit * 0.5} width={inner * 0.9} x={unit} y={top + unit} />
              <rect height={unit * 0.5} width={inner * 0.6} x={unit} y={top + unit * 2} />
            </g>
          ))}
        </g>
        {(target === 'screen' || target === 'fullPage') && (
          <rect className="screenshot-mark" height={height} width={width} />
        )}
        {target === 'fullPage' && (
          <g transform={`translate(${width / 2} ${height * 0.93}) scale(${height / 32})`}>
            <circle className="screenshot-more-below" r="1.3" />
            <path className="screenshot-more-arrow" d="M0-.65V.6M-.55.1 0 .65.55.1" />
          </g>
        )}
        {target === 'section' && (
          <rect
            className="screenshot-mark"
            height={unit * 3.5}
            width={inner}
            x={unit}
            y={unit * 4.5}
          />
        )}
        {target === 'area' && <AreaBox values={values} />}
      </svg>
      {busy && <CaptureProgress shot={shot} />}
    </div>
  );
}
