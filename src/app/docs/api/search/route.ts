import { after } from 'next/server';
import { createDocsSearch } from '@/lib/search/docs-search';
import { isSearchLogEnabled, logSearch } from '@/lib/search/log';

const docsSearch = createDocsSearch({ changelogs: false });

/** The Fumadocs search response, unchanged. Logs the search after the response is sent. */
export async function GET(request: Request) {
  const response = await docsSearch.GET(request);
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
