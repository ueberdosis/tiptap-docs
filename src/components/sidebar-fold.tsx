'use client';
// "Collapse subfolders" and "Expand subfolders" of a top-level sidebar entry. The provider, the
// button and the hooks share one signal, so they live in one file.
import { usePathname } from 'fumadocs-core/framework';
import { useFolder } from 'fumadocs-ui/components/sidebar/base';
import { ChevronsDownUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';
import { FolderKey, forgetBelow, rememberedFolder, rememberFolder } from './sidebar-remember-open';
import { Tip } from './tip';

type FoldAction = 'collapse' | 'expand';
type FoldAll = { action: FoldAction | null; count: number };

/** Whether a folder inside the top-level entry around `button` is open. */
function hasOpenFolder(button: HTMLButtonElement) {
  return Boolean(button.closest('[data-entry]')?.querySelector('[data-subfolder][data-open]'));
}

const FoldSignal = createContext<FoldAll>({ action: null, count: 0 });
const SetFoldSignal = createContext<(action: FoldAction) => void>(() => {});

/**
 * Holds the last "Collapse subfolders" or "Expand subfolders" of one top-level entry, until the
 * next navigation opens the folders of the new page again.
 */
export function FoldAllProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [signal, setSignal] = useState<FoldAll>({ action: null, count: 0 });
  const [foldedOn, setFoldedOn] = useState(pathname);
  if (foldedOn !== pathname) {
    setFoldedOn(pathname);
    setSignal(({ count }) => ({ action: null, count }));
  }
  return (
    <FoldSignal value={signal}>
      <SetFoldSignal value={(action) => setSignal(({ count }) => ({ action, count: count + 1 }))}>
        {children}
      </SetFoldSignal>
    </FoldSignal>
  );
}

/**
 * The open state a folder starts with, and whether it may open for the current page. Closed
 * folders don't mount their children, so a folder that mounts after "Expand subfolders" opens, and
 * one that mounts after "Collapse subfolders" stays closed, even on the current page's path. So does
 * a folder the reader closed on this page, until the next navigation.
 */
export function useFoldDefault(key: string, defaultOpen: boolean | undefined) {
  const { action } = use(FoldSignal);
  const pathname = usePathname();
  const [remembered] = useState(() => rememberedFolder(key));
  const [closedOn, setClosedOn] = useState(remembered?.open === false && remembered.pathname);
  if (closedOn && closedOn !== pathname) setClosedOn(false);
  return {
    defaultOpen: remembered?.open ?? (action ? action === 'expand' : defaultOpen),
    openForPage: action !== 'collapse' && closedOn !== pathname,
  };
}

/** Inside a Fumadocs folder: follows the fold-all button, and remembers the open state. */
export function FolderState() {
  const { action, count } = use(FoldSignal);
  const key = use(FolderKey);
  const { open = false, setOpen } = useFolder() ?? {};
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const handled = useRef(count);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    rememberFolder(key, { open, pathname: pathnameRef.current });
  }, [key, open]);
  useEffect(() => {
    if (handled.current === count) return;
    handled.current = count;
    const next = action === 'expand';
    setOpen?.(next);
    // A folder that already was in this state doesn't change, so the effect above doesn't run.
    rememberFolder(key, { open: next, pathname: pathnameRef.current });
  }, [action, count, key, setOpen]);
  return null;
}

/**
 * The fold-all button at the end of a top-level entry's row. It collapses while a folder inside is
 * open, and expands otherwise. It also opens the entry itself.
 *
 * The entry carries `group/entry` and `data-entry`, the folders inside `data-subfolder`. Base UI
 * sets `data-open` on an open folder, so the icon needs no state. The tooltip sits outside the entry,
 * so its text is read when the pointer or the focus arrives.
 *
 * With a mouse it shows on hover or keyboard focus. Until then it takes no clicks, so a tap there
 * reaches the row. Without hover it always shows.
 */
export function FoldAllButton({ title }: { title: string }) {
  const fold = use(SetFoldSignal);
  const setOpen = useFolder()?.setOpen;
  const key = use(FolderKey);
  const [tip, setTip] = useState('Expand subfolders');
  const readTip = (button: HTMLButtonElement) =>
    setTip(hasOpenFolder(button) ? 'Collapse subfolders' : 'Expand subfolders');
  const button = (
    <button
      type="button"
      data-fold-all
      onPointerEnter={(event) => readTip(event.currentTarget)}
      onFocus={(event) => readTip(event.currentTarget)}
      onClick={(event) => {
        const action = hasOpenFolder(event.currentTarget) ? 'collapse' : 'expand';
        forgetBelow(key);
        setOpen?.(true);
        fold(action);
      }}
      className="absolute inset-y-0 end-1 my-auto size-6 rounded-md text-fd-muted-foreground opacity-0 pointer-events-none outline-none transition-[color,background-color,opacity] motion-reduce:transition-none hover:bg-fd-accent hover:text-fd-accent-foreground focus-visible:ring-2 focus-visible:ring-fd-ring focus-visible:opacity-100 focus-visible:pointer-events-auto group-hover/row:opacity-100 group-hover/row:pointer-events-auto [@media(hover:none)]:size-9 [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto [&_svg]:size-3.5"
    >
      <span className="hidden size-full place-items-center group-has-[[data-subfolder][data-open]]/entry:grid">
        <ChevronsDownUpIcon aria-hidden />
        <span className="sr-only">Collapse subfolders in {title}</span>
      </span>
      <span className="grid size-full place-items-center group-has-[[data-subfolder][data-open]]/entry:hidden">
        <ChevronsUpDownIcon aria-hidden />
        <span className="sr-only">Expand subfolders in {title}</span>
      </span>
    </button>
  );
  return <Tip text={tip} trigger={button} />;
}
