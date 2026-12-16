'use client';

import { Tooltip } from '@base-ui/react/tooltip';
import type { ReactElement } from 'react';

/**
 * A tooltip above `trigger`, on hover and on keyboard focus. The pointer passes through it, so it
 * never blocks what lies below it.
 */
export function Tip({ text, trigger }: { text?: string; trigger: ReactElement }) {
  if (!text) return trigger;
  return (
    <Tooltip.Root disableHoverablePopup>
      <Tooltip.Trigger delay={300} render={trigger} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} className="z-50">
          <Tooltip.Popup className="max-w-64 origin-(--transform-origin) rounded-md border bg-fd-popover px-2 py-1 text-xs text-fd-popover-foreground shadow-md transition-[opacity,scale] duration-150 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none">
            {text}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
