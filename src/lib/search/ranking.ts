import type { AdvancedOptions } from 'fumadocs-core/search/server';
import type { Navigation } from '@/lib/navigation';
import latest from '@/lib/navigation/latest.json';
import v2 from '@/lib/navigation/v2.json';
import { docsRoute, docsV2Route } from '@/lib/shared';
import type { VersionName } from '@/lib/versions';
import { getSearchAreas, normalizeSearchText } from './areas';
import {
  createRecordRanker,
  isKeywordRecord,
  type PageKeywords,
  type SearchRecord,
} from './record-rank';

/** Matching records shown per page in the search dialog. */
export const matchesPerPage = 2;

const areas: Record<VersionName, ReturnType<typeof getSearchAreas>> = {
  latest: getSearchAreas(latest as Navigation, docsRoute),
  v2: getSearchAreas(v2 as Navigation, docsV2Route),
};

/** A search record as the sorter gets it: `[internal id, score, document]`. */
type Hit = [number, number, SearchRecord];

/**
 * Orders the records of one search. If the whole query is an area name of `version`, the area's
 * overview comes first, then its other pages, then the rest. Within that, the level decides, then
 * the weighted score (see `createRecordRanker`). Page, URL and internal id break ties.
 */
function createHitComparator(
  query: string,
  version: VersionName | undefined,
  pageKeywords: PageKeywords,
) {
  const area = version ? areas[version].get(normalizeSearchText(query)) : undefined;
  const rankRecord = createRecordRanker(query, pageKeywords);
  const ranks = new Map<number, { tier: number; level: number; score: number }>();
  const rank = ([id, score, record]: Hit) => {
    let value = ranks.get(id);
    if (value) return value;
    const { level, weight } = rankRecord(record);
    const tier = !area
      ? 0
      : record.page_id === area.overview
        ? 2
        : area.pages.has(record.page_id)
          ? 1
          : 0;
    value = { tier, level, score: score * weight };
    ranks.set(id, value);
    return value;
  };
  return (a: Hit, b: Hit) => {
    const left = rank(a);
    const right = rank(b);
    return (
      right.tier - left.tier ||
      right.level - left.level ||
      right.score - left.score ||
      a[2].page_id.localeCompare(b[2].page_id) ||
      a[2].url.localeCompare(b[2].url) ||
      a[0] - b[0]
    );
  };
}

function versionOf(where: unknown): VersionName | undefined {
  const tags = (where as { tags?: { containsAll?: unknown } } | undefined)?.tags?.containsAll;
  if (!Array.isArray(tags)) return undefined;
  return tags.includes('v2') ? 'v2' : tags.includes('latest') ? 'latest' : undefined;
}

type Plugin = NonNullable<AdvancedOptions['plugins']>[number];

/**
 * Ranks each search with `createHitComparator`. The sorter lives on the search's own parameters,
 * so searches never share state. A keyword hit shows its page, but not the keyword itself.
 */
export function createRankingPlugin(pageKeywords: PageKeywords): Plugin {
  return {
    name: 'tiptap-docs-ranking',
    beforeSearch(_db, params) {
      if (typeof params.term !== 'string') return;
      const sortBy = createHitComparator(params.term, versionOf(params.where), pageKeywords);
      Object.assign(params, { sortBy });
    },
    afterSearch(_db, _params, _language, results) {
      for (const group of results.groups ?? [])
        group.result = group.result
          .filter(
            ({ document }) => !isKeywordRecord(document as unknown as SearchRecord, pageKeywords),
          )
          .slice(0, matchesPerPage);
    },
  };
}
