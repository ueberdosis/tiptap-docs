'use client';

import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { SearchIcon, XIcon } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FilterSelect, type FilterSelectOption } from '@/components/filter-select';
import { cn } from '@/lib/cn';

/** Records whether the item with `id` is visible. `visible: null` removes it. */
type Report = (id: string, visible: boolean | null) => void;

/** Selected values per facet `param`. A facet without selected values is left out. */
type FacetSelection = Record<string, string[]>;

type FilterState = {
  /** The selected filter value, or null for all. */
  selected: string | null;
  facets: FacetSelection;
  /** Lower-case search text, empty for none. */
  query: string;
  /** True while a filter button, a facet or the search text narrows the items. */
  filtered: boolean;
  report: Report;
};

const FilterContext = createContext<FilterState>({
  selected: null,
  facets: {},
  query: '',
  filtered: false,
  report: () => {},
});

/** Report of the nearest `CardFilterGroup`. */
const GroupContext = createContext<Report>(() => {});

/**
 * Item visibility by id, and a `report` that updates it. `anyVisible` is true while no item has
 * reported yet.
 */
function useVisibility() {
  const [items, setItems] = useState<ReadonlyMap<string, boolean>>(new Map());
  const report = useCallback<Report>((id, visible) => {
    setItems((current) => {
      if (current.get(id) === visible || (visible === null && !current.has(id))) return current;
      const next = new Map(current);
      if (visible === null) next.delete(id);
      else next.set(id, visible);
      return next;
    });
  }, []);
  const visibleCount = [...items.values()].filter(Boolean).length;
  const anyVisible = items.size === 0 || visibleCount > 0;
  return { report, anyVisible, visibleCount, total: items.size };
}

/** Sets or removes `key` in the URL query, without a new history entry or scrolling. */
function writeParam(key: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(window.history.state, '', url);
}

/** A filter button. A string is its own label and value. */
export type CardFilterOption = string | { value: string; label: string };

/** A dropdown filter where readers pick several values. */
export type CardFilterFacet = {
  /** URL query key, also the key in `CardFilterItem`'s `facets`. Values are comma-separated. */
  param: string;
  /** Name on the dropdown, for example "Plan". */
  label: string;
  options: FilterSelectOption[];
};

export type CardFilterProps = {
  /** Filters, one button each, after "All". Empty for no buttons, not even "All". */
  filters?: CardFilterOption[];
  /**
   * Dropdown filters. With facets, the filter bar sticks while scrolling and shows a count and a
   * reset button. An item shows when it matches every facet with a selection.
   */
  facets?: CardFilterFacet[];
  /** URL query key of the selected filter. Use a different key for each filter on a page. */
  param?: string;
  /** Shows a search field before the buttons. */
  search?: boolean;
  /** Text shown when no item is visible. */
  empty?: string;
  children?: ReactNode;
};

/**
 * The filter bar with dropdowns. It sticks below Fumadocs' header, so readers can change the
 * filters anywhere in a long list, and takes the page background. Spacious sets `--fd-docs-row-3`
 * (header and table of contents bar) only below `md`. From `md` the page panel scrolls, its top
 * padding clears the header, and the header fades to transparent. So while stuck, the bar fills
 * the space behind the header, and cards fade out under the bar instead of being cut.
 */
const stickyBar = cn(
  'sticky top-(--fd-docs-row-3) z-5 -mx-4 mb-6 bg-fd-background px-4 py-2 md:top-0',
  'data-stuck:after:pointer-events-none data-stuck:after:absolute data-stuck:after:inset-x-0 data-stuck:after:top-full data-stuck:after:h-6 data-stuck:after:bg-linear-to-b data-stuck:after:from-fd-background data-stuck:after:to-transparent',
  'md:data-stuck:before:pointer-events-none md:data-stuck:before:absolute md:data-stuck:before:inset-x-0 md:data-stuck:before:bottom-full md:data-stuck:before:h-(--fd-header-height) md:data-stuck:before:bg-fd-background',
);

/** Headings below the sticky bar stay visible when readers jump to them. */
const belowStickyBar =
  'contents [&_h2]:scroll-mt-[calc(var(--fd-docs-row-3)+11rem)] md:[&_h2]:scroll-mt-36';

/**
 * Whether the bar is stuck: it no longer sits right below the sentinel placed before it. Listens
 * in the capture phase, since from `md` the page panel scrolls instead of the window.
 */
function useStuck(enabled: boolean) {
  const sentinel = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      if (!sentinel.current || !bar.current) return;
      const gap =
        bar.current.getBoundingClientRect().top - sentinel.current.getBoundingClientRect().bottom;
      setStuck(gap > 1);
    };
    update();
    document.addEventListener('scroll', update, { capture: true, passive: true });
    window.addEventListener('resize', update);
    return () => {
      document.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('resize', update);
    };
  }, [enabled]);

  return { sentinel, bar, stuck };
}

// Stable defaults, since the URL is read again whenever these props change.
const noFilters: CardFilterOption[] = [];
const noFacets: CardFilterFacet[] = [];

/**
 * Filter bar above `children`: a search field, buttons or dropdowns. Shows only the
 * `CardFilterItem`s that match the selected filters and the search text. Keeps them in the URL
 * query.
 */
export function CardFilterRoot({
  filters = noFilters,
  facets = noFacets,
  param = 'filter',
  search = false,
  empty,
  children,
}: CardFilterProps) {
  const searchParam = param === 'filter' ? 'search' : `${param}-search`;
  const options = useMemo(
    () =>
      filters.map((filter) =>
        typeof filter === 'string'
          ? {
              value: filter,
              label: filter,
              urlValue: filter.toLowerCase().replace(/\s+/g, ''),
            }
          : { ...filter, urlValue: filter.value },
      ),
    [filters],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedFacets, setSelectedFacets] = useState<FacetSelection>({});
  const [text, setText] = useState('');
  const { report, anyVisible, visibleCount, total } = useVisibility();

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const urlValue = query.get(param);
    setSelected(options.find((option) => option.urlValue === urlValue)?.value ?? null);
    setSelectedFacets(readFacets(query, facets));
    if (search) setText(query.get(searchParam) ?? '');
  }, [options, facets, param, search, searchParam]);

  const select = (value: string | null) => {
    setSelected(value);
    writeParam(param, options.find((option) => option.value === value)?.urlValue ?? null);
  };

  const selectFacet = (facetParam: string, values: string[]) => {
    setSelectedFacets((current) => ({ ...current, [facetParam]: values }));
    writeParam(facetParam, values.join(','));
  };

  const changeText = (value: string) => {
    setText(value);
    writeParam(searchParam, value);
  };

  const isFiltered =
    text !== '' || Object.values(selectedFacets).some((values) => values.length > 0);

  const reset = () => {
    changeText('');
    for (const facet of facets) selectFacet(facet.param, []);
  };

  const buttons: { label: string; value: string | null }[] = [
    { label: 'All', value: null },
    ...options,
  ];
  const state = useMemo(() => {
    const query = search ? text.trim().toLowerCase() : '';
    const facetSelected = Object.values(selectedFacets).some((values) => values.length > 0);
    return {
      selected,
      facets: selectedFacets,
      query,
      filtered: selected !== null || facetSelected || query !== '',
      report,
    };
  }, [selected, selectedFacets, search, text, report]);
  const hasFacets = facets.length > 0;
  const { sentinel, bar, stuck } = useStuck(hasFacets);

  return (
    <FilterContext value={state}>
      {hasFacets && <div ref={sentinel} aria-hidden className="h-6" />}
      <search
        ref={bar}
        aria-label="Filter"
        data-stuck={stuck || undefined}
        className={cn(
          'not-prose flex flex-wrap items-center gap-2',
          hasFacets ? stickyBar : 'my-6',
        )}
      >
        {search && (
          <div
            className={cn(
              'flex h-9 items-center gap-2 rounded-lg border bg-fd-secondary/50 ps-2.5 pe-1 text-sm text-fd-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-fd-ring sm:w-64',
              hasFacets ? 'min-w-0 flex-1 sm:flex-none' : 'w-full',
            )}
          >
            <SearchIcon className="size-4 shrink-0" aria-hidden />
            <input
              type="search"
              value={text}
              onChange={(event) => changeText(event.target.value)}
              placeholder="Filter…"
              aria-label="Filter"
              className="min-w-0 flex-1 bg-transparent text-fd-foreground outline-none placeholder:text-fd-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
              <button
                type="button"
                aria-label="Clear"
                onClick={() => changeText('')}
                className={buttonVariants({ variant: 'ghost', size: 'icon-xs' })}
              >
                <XIcon />
              </button>
            )}
          </div>
        )}
        {options.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {buttons.map(({ label, value }) => (
              <button
                key={label}
                type="button"
                aria-pressed={selected === value}
                onClick={() => select(value)}
                className={cn(
                  buttonVariants({
                    variant: selected === value ? 'secondary' : 'ghost',
                    size: 'sm',
                  }),
                  selected !== value && 'text-fd-muted-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {hasFacets && (
          <>
            {/* On phones, search and count share the first row and the dropdowns go below. */}
            <div className="flex flex-wrap gap-2 max-sm:order-last">
              {facets.map((facet) => (
                <FilterSelect
                  key={facet.param}
                  label={facet.label}
                  options={facet.options}
                  values={selectedFacets[facet.param] ?? []}
                  onChange={(values) => selectFacet(facet.param, values)}
                />
              ))}
            </div>
            <div className="ms-auto flex items-center gap-2 text-sm text-fd-muted-foreground">
              {/* Items report after hydration, so the server HTML has no count yet. */}
              <span aria-live="polite">{total > 0 && `${visibleCount} of ${total}`}</span>
              {isFiltered && (
                <button
                  type="button"
                  onClick={reset}
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                  Reset
                </button>
              )}
            </div>
          </>
        )}
        {empty && !anyVisible && (
          <p className="order-last w-full text-sm text-fd-muted-foreground">{empty}</p>
        )}
      </search>
      {hasFacets ? <div className={belowStickyBar}>{children}</div> : children}
    </FilterContext>
  );
}

/** Reads each facet's selected values from the URL query, keeping only known option values. */
function readFacets(query: URLSearchParams, facets: CardFilterFacet[]): FacetSelection {
  return Object.fromEntries(
    facets.map(({ param, options }) => [
      param,
      [...new Set((query.get(param) ?? '').split(','))].filter((value) =>
        options.some((option) => option.value === value),
      ),
    ]),
  );
}

export type CardFilterItemProps = {
  /** One filter value or several, for the buttons. */
  filter?: string | string[];
  /** Values per facet `param`, for the dropdowns. A missing facet matches no selection. */
  facets?: Record<string, string[]>;
  children?: ReactNode;
};

/** Shows `children` when they match the selected filters and contain the search text. */
export function CardFilterItem({ filter = [], facets = {}, children }: CardFilterItemProps) {
  const { selected, facets: selectedFacets, query, report } = use(FilterContext);
  const reportGroup = use(GroupContext);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    setText(ref.current?.textContent?.toLowerCase() ?? '');
  }, []);

  const filters = Array.isArray(filter) ? filter : [filter];
  const matchesFacets = Object.entries(selectedFacets).every(
    ([param, values]) =>
      values.length === 0 || (facets[param] ?? []).some((value) => values.includes(value)),
  );
  const visible =
    (selected === null || filters.includes(selected)) &&
    matchesFacets &&
    (query === '' || text.includes(query));

  useEffect(() => {
    report(id, visible);
    reportGroup(id, visible);
  }, [id, visible, report, reportGroup]);

  useEffect(
    () => () => {
      report(id, null);
      reportGroup(id, null);
    },
    [id, report, reportGroup],
  );

  return (
    <div ref={ref} className={visible ? 'contents' : 'hidden'}>
      {children}
    </div>
  );
}

/**
 * Shows `children` only while nothing is filtered, for example a row of picks above the full list.
 * Cards in it are not `CardFilterItem`s, so filter results and the count show each card once.
 */
export function CardFilterUnfiltered({ children }: { children?: ReactNode }) {
  const { filtered } = use(FilterContext);
  return <div className={filtered ? 'hidden' : 'contents'}>{children}</div>;
}

/** Wraps part of the content, for example a heading and its cards. Hides when no item in it is visible. */
export function CardFilterGroup({ children }: { children?: ReactNode }) {
  const { report, anyVisible } = useVisibility();
  return (
    <GroupContext value={report}>
      <div className={anyVisible ? 'contents' : 'hidden'}>{children}</div>
    </GroupContext>
  );
}
