'use client';

import { Tabs as FumadocsTabs, Tab } from 'fumadocs-ui/components/tabs';
import type { ComponentProps, KeyboardEvent, SyntheticEvent } from 'react';

export { Tab };

/** Old and new panels swap over a few frames. After this time, the page has its final height. */
const SETTLE_MS = 300;

/** Keys that switch the tab from the keyboard. */
const TAB_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'Enter',
  ' ',
]);

/** The element that scrolls `element`. The docs page scrolls in a container, not in the window. */
function getScroller(element: Element) {
  let parent = element.parentElement;
  while (parent) {
    const { overflowY } = getComputedStyle(parent);
    if (/auto|scroll/.test(overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
    parent = parent.parentElement;
  }
  return document.documentElement;
}

/** Keeps the tab the reader used where it is while the tabs above it change their height. */
function keepPosition(event: SyntheticEvent) {
  const tab = (event.target as Element).closest('[role="tab"]');
  if (!tab) return;
  const scroller = getScroller(tab);
  const top = tab.getBoundingClientRect().top;
  // The browser's own correction follows text that the click hides, and jumps
  scroller.style.overflowAnchor = 'none';

  // Runs after layout and before paint, so the reader never sees the wrong position
  const observer = new ResizeObserver(() => {
    scroller.scrollBy({ top: tab.getBoundingClientRect().top - top, behavior: 'instant' });
  });
  for (const list of scroller.querySelectorAll('[role="tablist"]')) {
    if (list.parentElement) observer.observe(list.parentElement);
  }

  setTimeout(() => {
    observer.disconnect();
    scroller.style.overflowAnchor = '';
  }, SETTLE_MS);
}

function keepPositionOnKey(event: KeyboardEvent) {
  if (TAB_KEYS.has(event.key)) keepPosition(event);
}

/**
 * Fumadocs' `Tabs` for a page with several tab groups that share a `groupId`. One click or key press
 * switches all of them, and the page stays where the reader was.
 */
export function Tabs(props: ComponentProps<typeof FumadocsTabs>) {
  return (
    <FumadocsTabs {...props} onClickCapture={keepPosition} onKeyDownCapture={keepPositionOnKey} />
  );
}
