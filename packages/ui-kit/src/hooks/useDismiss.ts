/*
 * Escape bubbles from the innermost open area outwards; the first one to handle it marks the event
 * with preventDefault, so a color popover closes before the settings drawer that contains it.
 * Outside presses close on pointerdown by default, so dragging a text selection out of the area does
 * not close it. Pass outsideEvent 'click' when closing moves the layout (an inline panel on mobile):
 * on pointerdown the control under the finger shifts and the tap misses it.
 */
import { type RefObject, useEffect, useRef } from 'react';

type DismissOptions = { outsideClick?: boolean; outsideEvent?: 'pointerdown' | 'click' };
export type DismissReason = 'escape' | 'outside';

export function useDismiss(
  area: RefObject<HTMLElement | null>,
  open: boolean,
  onDismiss: (reason: DismissReason) => void,
  { outsideClick = false, outsideEvent = 'pointerdown' }: DismissOptions = {},
) {
  const dismiss = useRef(onDismiss);

  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!open) return;
    const element = area.current;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      dismiss.current('escape');
    }

    function onOutside(event: Event) {
      if (element && event.target instanceof Node && !element.contains(event.target)) {
        dismiss.current('outside');
      }
    }

    element?.addEventListener('keydown', onKeyDown);
    if (outsideClick) document.addEventListener(outsideEvent, onOutside);
    return () => {
      element?.removeEventListener('keydown', onKeyDown);
      document.removeEventListener(outsideEvent, onOutside);
    };
  }, [area, open, outsideClick, outsideEvent]);
}
