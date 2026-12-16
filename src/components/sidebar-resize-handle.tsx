'use client';
// The width of the desktop sidebar. The width the reader chose is kept in `localStorage` and set as
// `--sidebar-width` on `<html>`, which the classes in `sidebarWidth` read. The classes, the inline
// script and the handle share that variable, so they live in one file.
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

const MAX_WIDTH = 440;
const KEY_STEP = 16;
const STORAGE_KEY = 'tiptap-docs:sidebar-width';

/**
 * The sidebar's width, for an element inside Fumadocs' layout. The default grows in windows from
 * 1440px and 1680px. It is also the minimum: a smaller chosen width only applies in smaller windows.
 */
export const sidebarWidth =
  'layout:[--sidebar-min-width:268px] min-[90rem]:layout:[--sidebar-min-width:300px] min-[105rem]:layout:[--sidebar-min-width:340px] md:layout:[--fd-sidebar-width:max(var(--sidebar-min-width),var(--sidebar-width,0px))]';

const savedWidthScript = `try {
  const width = Number(localStorage.getItem('${STORAGE_KEY}'));
  if (width > 0) document.documentElement.style.setProperty('--sidebar-width', Math.min(width, ${MAX_WIDTH}) + 'px');
} catch {}`;

/** Sets the saved width before the first paint. Goes before the sidebar's content. */
export function SavedSidebarWidth() {
  return (
    <script
      // Runs from the server HTML only. A script that React adds in the browser never runs, so it
      // gets a data type there, which React does not warn about.
      type={typeof window === 'undefined' ? undefined : 'text/plain'}
      suppressHydrationWarning
      // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script from our own code
      dangerouslySetInnerHTML={{ __html: savedWidthScript }}
    />
  );
}

function readChosenWidth(): number | null {
  const value = document.documentElement.style.getPropertyValue('--sidebar-width');
  return value ? Number.parseFloat(value) : null;
}

function readMinWidth(): number | undefined {
  const layout = document.getElementById('fd-spacious-layout');
  if (!layout) return;
  return Number.parseFloat(getComputedStyle(layout).getPropertyValue('--sidebar-min-width'));
}

function subscribeToResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

function save(width: number | null) {
  try {
    if (width === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Storage may be blocked. The width then lasts until the page reloads.
  }
}

/**
 * The line between sidebar and page. Drag it, or focus it and press the left and right arrow keys,
 * to resize the sidebar. Double-click or Home resets the width.
 */
export function SidebarResizeHandle() {
  const [chosenWidth, setChosenWidth] = useState<number | null>(null);
  const minWidth = useSyncExternalStore(subscribeToResize, readMinWidth, () => undefined);
  const drag = useRef<{ startX: number; startWidth: number; moved: boolean }>(null);

  useEffect(() => setChosenWidth(readChosenWidth()), []);

  const width = minWidth && Math.max(minWidth, chosenWidth ?? 0);

  const apply = (next: number | null) => {
    const { style } = document.documentElement;
    if (next === null) style.removeProperty('--sidebar-width');
    else style.setProperty('--sidebar-width', `${next}px`);
    setChosenWidth(next);
  };

  const clamp = (next: number, min: number) => Math.min(MAX_WIDTH, Math.max(min, Math.round(next)));

  const reset = () => {
    apply(null);
    save(null);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!width || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: width, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !minWidth) return;
    const { startX, startWidth, moved } = drag.current;
    // Browsers may send a move without a movement right after the press.
    if (!moved && event.clientX === startX) return;
    drag.current.moved = true;
    apply(clamp(startWidth + event.clientX - startX, minWidth));
  };

  // Fires after a release and after a canceled drag. A click without a move saves nothing.
  // Saves the applied width, since a key press during the drag may have changed or reset it.
  const onLostPointerCapture = () => {
    if (drag.current?.moved) save(readChosenWidth());
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!width || !minWidth) return;
    if (event.key === 'Home') reset();
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const next = clamp(width + (event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP), minWidth);
      if (next !== width) {
        apply(next);
        save(next);
      }
    } else return;
    event.preventDefault();
  };

  return (
    // A focusable separator is the ARIA window splitter, which <hr> can't be.
    // biome-ignore lint/a11y/useSemanticElements: see above
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      aria-valuemin={minWidth}
      aria-valuemax={MAX_WIDTH}
      aria-valuenow={width}
      title="Drag or use the arrow keys to resize. Double-click or press Home to reset."
      // Safari would select text while dragging.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onLostPointerCapture={onLostPointerCapture}
      onKeyDown={onKeyDown}
      onDoubleClick={reset}
      // Mostly over the page's empty edge, so the sidebar's scrollbar stays free. The layout
      // animates its columns. While dragging, the edge follows the pointer at once.
      className="group relative z-10 [grid-area:sidebar] -me-1.5 w-2 cursor-col-resize touch-none select-none justify-self-end outline-none active:layout:transition-none max-md:hidden print:hidden"
    >
      <span className="absolute inset-y-5 start-1.5 w-0.5 rounded-full bg-fd-primary/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:bg-fd-ring group-focus-visible:opacity-100 group-active:opacity-100 motion-reduce:transition-none" />
    </div>
  );
}
