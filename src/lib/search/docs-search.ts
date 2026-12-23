import { basename, extname } from 'node:path';
import { getBreadcrumbItems } from 'fumadocs-core/breadcrumb';
import { type AdvancedIndex, createSearchAPI } from 'fumadocs-core/search/server';
import { isPackageChangelog, source, v2Source } from '@/lib/source';
import type { VersionName } from '@/lib/versions';
import { createRankingPlugin, matchesPerPage } from './ranking';
import type { PageKeywords } from './record-rank';

type Docs = typeof source | typeof v2Source;
type DocsPage = ReturnType<Docs['getPages']>[number];

const titleOf = (page: DocsPage) => page.data.title ?? basename(page.path, extname(page.path));

/**
 * Search indexes of the pages of a version, tagged with the version name.
 * Each keyword of a page is a passage of its own.
 */
function versionIndexes(docs: Docs, tag: VersionName, changelogs: boolean): AdvancedIndex[] {
  const tree = docs.getPageTree();
  return docs
    .getPages()
    .filter((page) => changelogs || !isPackageChangelog(page))
    .map((page) => ({
      id: page.url,
      url: page.url,
      title: titleOf(page),
      description: page.data.description,
      structuredData: {
        ...page.data.structuredData,
        contents: [
          ...(page.data.keywords ?? []).map((content) => ({ heading: undefined, content })),
          ...page.data.structuredData.contents,
        ],
      },
      breadcrumbs: getBreadcrumbItems(page.url, tree, { includeSeparator: true }).flatMap((item) =>
        typeof item.name === 'string' ? [item.name] : [],
      ),
      tag,
    }));
}

const pageKeywords: PageKeywords = new Map(
  [...source.getPages(), ...v2Source.getPages()].flatMap((page) =>
    page.data.keywords
      ? [[page.url, { title: titleOf(page), keywords: new Set(page.data.keywords) }]]
      : [],
  ),
);

// Keyword hits are removed after the search, so leave room for them.
const mostKeywords = Math.max(0, ...[...pageKeywords.values()].map((page) => page.keywords.size));

/**
 * Creates the ranked search of both docs versions. Pass the version as `tag` when searching.
 * It builds its index right away, so create it once per server instance, not per request.
 *
 * `changelogs` adds the package changelogs, which only latest has. The search dialog leaves
 * them out. The MCP servers include them, since a coding agent wants to know what changed in
 * which release. They get an index of their own, because more pages in an index shift the
 * scores of all its pages.
 */
export function createDocsSearch({ changelogs }: { changelogs: boolean }) {
  return createSearchAPI('advanced', {
    indexes: [
      ...versionIndexes(source, 'latest', changelogs),
      ...versionIndexes(v2Source, 'v2', changelogs),
    ],
    plugins: [createRankingPlugin(pageKeywords)],
    search: { groupBy: { properties: ['page_id'], maxResult: matchesPerPage + mostKeywords } },
  });
}
