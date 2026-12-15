import { basename, extname } from 'node:path';
import { getBreadcrumbItems } from 'fumadocs-core/breadcrumb';
import { type AdvancedIndex, createSearchAPI } from 'fumadocs-core/search/server';
import { after } from 'next/server';
import { isSearchLogEnabled, logSearch } from '@/lib/search/log';
import { matchesPerPage, rankingPlugin } from '@/lib/search/ranking';
import { isPackageChangelog, source, v2Source } from '@/lib/source';
import type { VersionName } from '@/lib/versions';

/**
 * Search indexes of the pages of a version, tagged with the version name.
 * Package changelogs are left out.
 */
function versionIndexes(docs: typeof source | typeof v2Source, tag: VersionName): AdvancedIndex[] {
  const tree = docs.getPageTree();
  return docs
    .getPages()
    .filter((page) => !isPackageChangelog(page))
    .map((page) => ({
      id: page.url,
      url: page.url,
      title: page.data.title ?? basename(page.path, extname(page.path)),
      description: page.data.description,
      structuredData: page.data.structuredData,
      breadcrumbs: getBreadcrumbItems(page.url, tree, { includeSeparator: true }).flatMap((item) =>
        typeof item.name === 'string' ? [item.name] : [],
      ),
      tag,
    }));
}

const search = createSearchAPI('advanced', {
  indexes: [...versionIndexes(source, 'latest'), ...versionIndexes(v2Source, 'v2')],
  plugins: [rankingPlugin],
  search: { groupBy: { properties: ['page_id'], maxResult: matchesPerPage } },
});

/** The Fumadocs search response, unchanged. Logs the search after the response is sent. */
export async function GET(request: Request) {
  const response = await search.GET(request);
  if (!isSearchLogEnabled()) return response;

  const copy = response.clone();
  after(async () => {
    const url = new URL(request.url);
    await logSearch({
      headers: request.headers,
      host: url.host,
      query: url.searchParams.get('query'),
      tag: url.searchParams.get('tag'),
      results: await copy.json().catch(() => null),
    });
  });
  return response;
}
