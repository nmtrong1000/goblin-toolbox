/*
 * The drawing and the image have the same frame, as wide as the screen of the device when there is room, so
 * the frame does not change after a capture.
 */
import type { CSSProperties, ReactNode } from 'react';
import { frameKind, type Screen } from '#/lib/screen.ts';

type DeviceFrameProps = { screen: Screen; children: ReactNode };

export function DeviceFrame({ screen, children }: DeviceFrameProps) {
  const style = { '--screen-width': `${screen.width}px` } as CSSProperties;

  return (
    <div className="screenshot-device" data-kind={frameKind(screen)} style={style}>
      {children}
    </div>
  );
}
