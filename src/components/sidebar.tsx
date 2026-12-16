'use client';
import { Menu } from '@base-ui/react/menu';
/**
 * Copy of the Fumadocs Spacious sidebar slot (`fumadocs-ui/layouts/spacious/slots/sidebar`,
 * fumadocs-ui 16.17.8), for `slots.sidebar` of the Spacious `DocsLayout`. Compare it with that file
 * on every Fumadocs update.
 *
 * Changes:
 * - `Folder`: a folder without an index page but with a `target` (`TargetFolder`) shows a link to
 *   `target` that also folds the folder open. The link is never marked active.
 * - `TabsMenu`: the tabs are also plain links in the server HTML, hidden from view, screen readers
 *   and the Tab key.
 * - `Folder`: a `section` folder shows as a small gray title that folds its entries. Its
 *   entries keep the look of top-level entries.
 * - Fold arrows sit left of the title, as in a file tree. Folder links say `aria-expanded`.
 * - The active entry has the same box as the hover fill, without Fumadocs' extra line.
 * - A top-level folder with folders inside has a "Collapse subfolders" or "Expand subfolders"
 *   button in its row (`sidebar-fold.tsx`).
 * - Folders remember their open state for the visit (`sidebar-remember-open.tsx`).
 * - `Sidebar`: wider in large windows, with a handle to resize it (`sidebar-resize-handle.tsx`).
 */
import { ScrollArea } from '@base-ui/react/scroll-area';
import { useTranslations } from '@fuma-translate/react';
import { cva } from 'class-variance-authority';
import { usePathname } from 'fumadocs-core/framework';
import Link from 'fumadocs-core/link';
import type * as PageTree from 'fumadocs-core/page-tree';
import {
  SidebarFolderContent as BaseSidebarFolderContent,
  SidebarFolderLink as BaseSidebarFolderLink,
  SidebarFolderTrigger as BaseSidebarFolderTrigger,
  SidebarItem as BaseSidebarItem,
  SidebarProvider as BaseSidebarProvider,
  type SidebarProviderProps as BaseSidebarProviderProps,
  SidebarSeparator as BaseSidebarSeparator,
  SidebarCollapseTrigger,
  SidebarDrawerContent,
  SidebarDrawerOverlay,
  SidebarFolder,
  SidebarTrigger,
  useFolder,
  useFolderDepth,
  useSidebar,
} from 'fumadocs-ui/components/sidebar/base';
import { createLinkItemRenderer } from 'fumadocs-ui/components/sidebar/link-item';
import { createPageTreeRenderer } from 'fumadocs-ui/components/sidebar/page-tree';
import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { useTabsGroups, useTreePath } from 'fumadocs-ui/contexts/tree';
import { isLayoutTabActive, type LayoutTab, LinkItem } from 'fumadocs-ui/layouts/shared';
import { useSpaciousLayout } from 'fumadocs-ui/layouts/spacious';
import {
  CheckIcon,
  ChevronsUpDownIcon,
  LanguagesIcon,
  MessageCircleIcon,
  SidebarIcon,
} from 'lucide-react';
import { type ComponentProps, type ReactNode, useEffect } from 'react';
import { cn } from '@/lib/cn';
import type { TargetFolder } from '@/lib/navigation';
import { FoldAllButton, FoldAllProvider, FolderState, useFoldDefault } from './sidebar-fold';
import { FolderKey, useChildKey } from './sidebar-remember-open';
import { SavedSidebarWidth, SidebarResizeHandle, sidebarWidth } from './sidebar-resize-handle';

/**
 * the hover fill comes from the gliding block of `SidebarItems`.
 * `ps-5` leaves room for the fold arrow, so titles line up with and without one.
 * The focus ring is inset, because a folder's content clips what sticks out.
 */
const itemVariants = cva(
  'relative flex w-full items-center gap-3 rounded-lg border-y-2 border-transparent ps-5 pe-2.5 py-1.5 text-start wrap-anywhere outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-fd-ring [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      active: {
        // Clipped inside the transparent border, so the fill matches the hover block.
        true: 'bg-fd-primary/10 bg-clip-padding text-fd-primary',
        false: 'text-fd-foreground/85 hover:text-fd-accent-foreground',
      },
    },
    defaultVariants: { active: false },
  },
);

/**
 * Fumadocs' fold arrow (`[data-icon]`), moved into the row's left padding.
 * The padding makes it 24px to click, since a near miss on a folder link opens the page. The
 * padding is even on all sides, since a closed arrow is the same icon turned around its center.
 */
const arrowLeft =
  '[&>[data-icon]]:absolute [&>[data-icon]]:start-0 [&>[data-icon]]:ms-0 [&>[data-icon]]:box-content [&>[data-icon]]:size-3 [&>[data-icon]]:p-1.5 [&>[data-icon]]:text-fd-muted-foreground/70 dark:in-[#nd-sidebar]:[&>[data-icon]]:text-fd-muted-foreground/60 [&>[data-icon]]:stroke-[2.75]';

export type SidebarProviderProps = Omit<BaseSidebarProviderProps, 'collapsible'>;

export function SidebarProvider(props: SidebarProviderProps) {
  return <BaseSidebarProvider {...props} />;
}

export function Sidebar({ className, ...props }: ComponentProps<'aside'>) {
  const { collapsed, mode } = useSidebar();
  const { slots } = useSpaciousLayout();
  if (mode !== 'full') return;
  return (
    <>
      <SavedSidebarWidth />
      <aside
        id="nd-sidebar"
        data-collapsed={collapsed}
        inert={collapsed}
        className={cn(
          '[grid-area:sidebar] flex min-h-0 overflow-clip text-sm max-md:hidden',
          sidebarWidth,
          collapsed && 'md:layout:[--fd-sidebar-col:--spacing(2)]',
          className,
        )}
        {...props}
      >
        <div
          className={cn(
            'flex flex-col shrink-0 w-(--fd-sidebar-width) transition-[opacity,translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            collapsed && '-translate-x-3 opacity-0 rtl:translate-x-3',
          )}
        >
          <div className="flex items-center gap-2 h-(--fd-header-height) my-2 ps-5.5 pe-3">
            <slots.navTitle className="inline-flex items-center gap-2 min-w-0 me-auto text-[0.9375rem] font-semibold" />
            <SidebarCollapseTrigger
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
                'size-8 text-fd-muted-foreground',
              )}
            >
              <SidebarIcon />
            </SidebarCollapseTrigger>
          </div>
          <div className="flex flex-col gap-2 px-3 empty:hidden">
            <TabsMenu />
            {slots.searchTrigger && (
              <slots.searchTrigger.full
                hideIfDisabled
                className="h-10 gap-3 rounded-xl ps-[calc(--spacing(2.5)-1px)] pe-2 [&_svg]:shrink-0"
              />
            )}
          </div>
          <SidebarViewport />
        </div>
      </aside>
      {!collapsed && <SidebarResizeHandle />}
    </>
  );
}

export function SidebarDrawer() {
  const { setOpen } = useSidebar();
  const {
    slots,
    menuItems,
    props: { aiChat },
  } = useSpaciousLayout();
  const t = useTranslations({ note: 'AI chat button' });
  return (
    <>
      <SidebarDrawerOverlay className="fixed z-40 inset-0 backdrop-blur-xs data-[state=open]:animate-fd-fade-in data-[state=closed]:animate-fd-fade-out" />
      <SidebarDrawerContent className="fixed z-40 inset-e-0 inset-y-0 flex flex-col w-[85%] max-w-95 text-[0.9375rem] bg-fd-background border-s shadow-lg data-[state=open]:animate-fd-sidebar-in data-[state=closed]:animate-fd-sidebar-out">
        <div className="flex items-center gap-1.5 h-(--fd-header-height) ps-3.5 pe-2.5 text-fd-muted-foreground">
          <div className="flex flex-1">
            {menuItems.map(
              (item, i) =>
                item.type === 'icon' && (
                  <LinkItem
                    // biome-ignore lint/suspicious/noArrayIndexKey: same as the Fumadocs original
                    key={i}
                    item={item}
                    aria-label={item.label}
                    className={buttonVariants({
                      variant: 'ghost',
                      size: 'icon-sm',
                      className: 'p-2',
                    })}
                  >
                    {item.icon}
                  </LinkItem>
                ),
            )}
          </div>
          {slots.languageSelect && (
            <slots.languageSelect.root>
              <LanguagesIcon className="size-4.5" />
              <slots.languageSelect.text />
            </slots.languageSelect.root>
          )}
          {slots.themeSwitch && <slots.themeSwitch className="p-0" />}
          <SidebarTrigger
            className={buttonVariants({ variant: 'ghost', size: 'icon-sm', className: 'p-2' })}
          >
            <SidebarIcon />
          </SidebarTrigger>
        </div>
        <div className="flex flex-col gap-2 px-3 empty:hidden">
          <TabsMenu />
          {aiChat && (
            <button
              type="button"
              className={cn(itemVariants(), 'ps-2.5 hover:bg-fd-accent/60')}
              onClick={() => {
                setOpen(false);
                aiChat.onOpenChange(true);
              }}
            >
              <MessageCircleIcon />
              {t('Ask AI')}
            </button>
          )}
        </div>
        <SidebarViewport />
      </SidebarDrawerContent>
    </>
  );
}

function TabsMenu() {
  const {
    props: { tabs },
  } = useSpaciousLayout();
  const t = useTranslations();
  const pathname = usePathname();
  const path = useTreePath();
  const options =
    useTabsGroups(tabs).findLast((group) => typeof group.active?.root !== 'string')?.options ?? [];
  const selected = options.findLast((tab) => isLayoutTabActive(tab, path, pathname));
  if (options.length === 0) return;
  return (
    <Menu.Root>
      <ul className="sr-only">
        {options.map((tab, i) =>
          tab.unlisted && tab !== selected ? null : (
            // biome-ignore lint/suspicious/noArrayIndexKey: same as the menu items below
            <li key={i}>
              <Link href={tab.url} aria-hidden tabIndex={-1}>
                {tab.title}
              </Link>
            </li>
          ),
        )}
      </ul>
      <Menu.Trigger className="flex w-full h-10 items-center gap-3 rounded-xl border bg-fd-secondary/50 ps-[calc(--spacing(2.5)-1px)] pe-2.5 text-start font-medium outline-none transition-colors hover:bg-fd-accent focus-visible:ring-2 focus-visible:ring-fd-ring data-popup-open:bg-fd-accent [&_svg]:size-4 [&_svg]:shrink-0">
        {selected && <TabIcon tab={selected} />}
        <span className={cn('flex-1 truncate', !selected && 'text-fd-muted-foreground')}>
          {selected ? selected.title : t('Layout Tab', { note: 'layout tab trigger' })}
        </span>
        <ChevronsUpDownIcon className="size-3.5! text-fd-muted-foreground" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          align="start"
          sideOffset={8}
          alignOffset={-4}
          positionMethod="fixed"
          className="z-50"
        >
          <Menu.Popup className="flex flex-col w-[calc(var(--anchor-width)+--spacing(2))] max-h-(--available-height) overflow-y-auto p-1 rounded-2xl border bg-fd-popover text-sm text-fd-popover-foreground shadow-lg outline-none origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-97 data-ending-style:duration-100 motion-reduce:transition-none">
            {options.map((tab, i) => {
              if (tab.unlisted && tab !== selected) return null;
              return (
                <Menu.LinkItem
                  // biome-ignore lint/suspicious/noArrayIndexKey: same as the Fumadocs original
                  key={i}
                  closeOnClick
                  render={<Link href={tab.url} {...tab.props} />}
                  className={cn(
                    'flex w-full min-h-9 items-start gap-3 rounded-lg px-[calc(--spacing(2.5)-1px)] py-2 text-start outline-none transition-colors duration-100 data-highlighted:bg-fd-accent data-highlighted:text-fd-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0',
                    tab.props?.className,
                  )}
                >
                  <TabIcon tab={tab} className="mt-0.5" />
                  <span className="flex flex-col flex-1 min-w-0">
                    <span className="truncate font-medium">{tab.title}</span>
                    {tab.description && (
                      <span className="truncate text-xs text-fd-muted-foreground">
                        {tab.description}
                      </span>
                    )}
                  </span>
                  {tab === selected && <CheckIcon className="mt-0.5 text-fd-primary" />}
                </Menu.LinkItem>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function TabIcon({ tab, className }: { tab: LayoutTab; className?: string }) {
  return (
    <span
      className={cn(
        'flex items-center justify-center shrink-0 size-4 font-medium',
        !tab.icon && 'rounded bg-fd-muted text-[10px] text-fd-muted-foreground',
        className,
      )}
    >
      {tab.icon ?? (typeof tab.title === 'string' ? tab.title.charAt(0) : null)}
    </span>
  );
}

function SidebarViewport() {
  return (
    <ScrollArea.Root className="min-h-0 flex-1 mt-2">
      <ScrollArea.Viewport className="size-full overscroll-contain px-3 pt-4 pb-8 mask-t-from-[calc(100%-16px)] mask-b-from-[calc(100%-32px)]">
        <SidebarItems />
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar
        className={(s) =>
          cn('flex w-1.5 py-2 select-none transition-opacity', !s.hovering && 'opacity-0')
        }
      >
        <ScrollArea.Thumb className="flex-1 rounded-full bg-fd-border" />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}

function SidebarItems() {
  const { menuItems } = useSpaciousLayout();
  const links = menuItems.filter((item) => item.type !== 'icon');
  return (
    <div ref={follow} className="relative flex flex-col">
      <div
        aria-hidden
        className="absolute top-0 left-0 py-0.5 rounded-lg bg-fd-accent/60 bg-clip-content opacity-0 pointer-events-none transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:transition-[translate,width,height,opacity]"
      />
      {links.map((item, i) => (
        <SidebarLinkItem
          // biome-ignore lint/suspicious/noArrayIndexKey: same as the Fumadocs original
          key={i}
          item={item}
          className={cn(i === links.length - 1 && 'mb-6')}
        />
      ))}
      <div className="flex flex-col">
        <SidebarPageTree Folder={Folder} />
      </div>
    </div>
  );
}

/** a soft block glides to the item under the mouse or keyboard focus */
function follow(area: HTMLDivElement | null) {
  const block = area?.firstElementChild;
  if (!area || !(block instanceof HTMLElement)) return;
  let current: Element | null = null;
  const show = (item: Element | null) => {
    if (item === current) return;
    block.style.transitionProperty = current ? '' : 'opacity';
    current = item;
    if (!item) {
      block.style.opacity = '0';
      return;
    }
    const rect = item.getBoundingClientRect();
    const origin = area.getBoundingClientRect();
    block.style.translate = `${rect.left - origin.left}px ${rect.top - origin.top}px`;
    block.style.width = `${rect.width}px`;
    block.style.height = `${rect.height}px`;
    block.style.opacity = item.matches('[data-active=true]') ? '0' : '1';
  };
  const itemOf = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return null;
    // The fold-all button sits inside a row, so the row keeps its fill.
    const foldAll = target.closest('[data-fold-all]');
    return foldAll ? foldAll.previousElementSibling : target.closest('a[href], button');
  };
  const controller = new AbortController();
  const { signal } = controller;
  area.addEventListener(
    'pointerover',
    (e) => {
      const item = itemOf(e.target);
      if (item && e.pointerType === 'mouse') show(item);
    },
    { signal },
  );
  area.addEventListener('pointerleave', () => show(null), { signal });
  area.addEventListener(
    'focusin',
    (e) => {
      if (e.target instanceof Element && e.target.matches(':focus-visible')) show(itemOf(e.target));
    },
    { signal },
  );
  area.addEventListener(
    'focusout',
    () => {
      if (!area.matches(':hover')) show(null);
    },
    { signal },
  );
  return () => controller.abort();
}

function SidebarSeparator({ className, ...props }: ComponentProps<typeof BaseSidebarSeparator>) {
  const depth = useFolderDepth();
  return (
    <BaseSidebarSeparator
      data-separator
      className={cn(
        'mb-1.5 px-2.5 text-xs font-medium text-fd-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0',
        depth > 0 && 'mt-4 first:mt-1',
        className,
      )}
      {...props}
    />
  );
}

function SidebarItem({ active, className, ...props }: ComponentProps<typeof BaseSidebarItem>) {
  return (
    <BaseSidebarItem
      active={active}
      className={cn(itemVariants({ active }), className)}
      {...props}
    />
  );
}

function SidebarFolderTrigger({
  className,
  ...props
}: ComponentProps<typeof BaseSidebarFolderTrigger>) {
  return (
    <BaseSidebarFolderTrigger {...props} className={cn(itemVariants(), arrowLeft, className)} />
  );
}

function SidebarFolderLink({
  active,
  className,
  ...props
}: ComponentProps<typeof BaseSidebarFolderLink>) {
  const open = useFolder()?.open;
  return (
    <BaseSidebarFolderLink
      active={active}
      aria-expanded={open}
      className={cn(itemVariants({ active }), arrowLeft, className)}
      {...props}
    />
  );
}

function SidebarFolderContent({
  children,
  active,
  section = false,
  ...props
}: ComponentProps<typeof BaseSidebarFolderContent> & { active?: boolean; section?: boolean }) {
  const setOpen = useFolder()?.setOpen;
  const pathname = usePathname();
  const activePath = active ? pathname : undefined;
  // Fumadocs only reopens when defaultOpen changes. Keep other folders mounted on navigation.
  useEffect(() => {
    if (activePath) setOpen?.(true);
  }, [activePath, setOpen]);

  // A section's entries keep the look of top-level entries: no indent, no line.
  if (section) {
    return (
      <BaseSidebarFolderContent {...props} className="flex flex-col">
        {children}
      </BaseSidebarFolderContent>
    );
  }
  return (
    <BaseSidebarFolderContent {...props} className="relative flex flex-col ms-3 ps-1">
      <span className="absolute start-0 inset-y-1 w-px bg-fd-border" />
      {children}
    </BaseSidebarFolderContent>
  );
}

/** Same comparison as `isActive` in `fumadocs-ui/utils/urls`. */
function normalize(url: string) {
  return url.length > 1 && url.endsWith('/') ? url.slice(0, -1) : url;
}

/**
 * Lighter than the entries, so the section title stands back, at 4.5:1 contrast or more.
 * Fumadocs' muted color is brighter in `#nd-sidebar` than in the phone drawer in dark mode, so the
 * opacities differ there, here and for the arrow and the labels.
 * The row keeps an entry's height (36px with `text-sm`), so it is as easy to click.
 */
const sectionTitle =
  'min-h-9 text-xs font-normal text-fd-muted-foreground/82 dark:text-fd-muted-foreground/85 dark:in-[#nd-sidebar]:text-fd-muted-foreground/70 hover:text-fd-foreground dark:hover:text-fd-foreground dark:in-[#nd-sidebar]:hover:text-fd-foreground';

/**
 * An open section hides its arrow, so the title reads as a heading. With a mouse, the arrow shows
 * while the row or its fold-all button is hovered or has keyboard focus. Its place stays, so the
 * title doesn't move. Without hover it always shows.
 */
const sectionArrow =
  '[@media(hover:hover)]:[&[data-panel-open]:not(:hover,:focus-visible,:has(+[data-fold-all]:is(:hover,:focus-visible)))>[data-icon]]:opacity-0';

/** The default Fumadocs folder, plus a link for a folder with a `target`, and sections. */
function Folder({ item, children }: { item: PageTree.Folder; children: ReactNode }) {
  const pathname = usePathname();
  const path = useTreePath();
  const { title, target, section = false } = item as TargetFolder;
  const key = useChildKey(title);
  const { defaultOpen, openForPage } = useFoldDefault(key, item.defaultOpen);
  const holdsPage = openForPage && path.includes(item);
  const topLevel = useFolderDepth() === 0;
  // Only an entry with folders inside has something to collapse or expand.
  const foldsAll = topLevel && item.children.some((child) => child.type === 'folder');
  let head: ReactNode;
  if (item.index) {
    head = (
      <SidebarFolderLink
        href={item.index.url}
        active={normalize(item.index.url) === normalize(pathname)}
        external={item.index.external}
      >
        {item.icon}
        {item.name}
      </SidebarFolderLink>
    );
  } else if (target) {
    head = (
      <SidebarFolderLink href={target} active={false}>
        {item.icon}
        {item.name}
      </SidebarFolderLink>
    );
  } else {
    head = (
      <SidebarFolderTrigger className={cn(section && [sectionTitle, sectionArrow])}>
        {item.icon}
        {item.name}
      </SidebarFolderTrigger>
    );
  }
  const content = (
    <SidebarFolderContent active={holdsPage} section={section}>
      {children}
    </SidebarFolderContent>
  );
  return (
    <FolderKey value={key}>
      <SidebarFolder
        collapsible={item.collapsible}
        active={holdsPage}
        defaultOpen={defaultOpen}
        data-entry={topLevel || undefined}
        data-subfolder={!topLevel || undefined}
        // After a divider, the divider's own margins space the section, so the line sits halfway
        // between the entries above and below it.
        className={cn(
          topLevel && 'group/entry',
          section && 'mt-6 first:mt-0 [[data-separator]+&]:mt-0',
        )}
      >
        <FolderState />
        {foldsAll ? (
          <FoldAllProvider>
            <div className="group/row relative">
              {head}
              <FoldAllButton title={title} />
            </div>
            {content}
          </FoldAllProvider>
        ) : (
          <>
            {head}
            {content}
          </>
        )}
      </SidebarFolder>
    </FolderKey>
  );
}

const SidebarPageTree = createPageTreeRenderer({
  SidebarFolder,
  SidebarFolderContent,
  SidebarFolderLink,
  SidebarFolderTrigger,
  SidebarItem,
  SidebarSeparator,
});

const SidebarLinkItem = createLinkItemRenderer({
  SidebarFolder,
  SidebarFolderContent,
  SidebarFolderLink,
  SidebarFolderTrigger,
  SidebarItem,
});
