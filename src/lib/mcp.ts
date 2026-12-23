import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { registerSearchTool, registerSourceTools } from 'fumadocs-core/mcp';
import type { SearchServer } from 'fumadocs-core/search/server';
import type { docsLlms } from '@/lib/llms';
import { createDocsSearch } from '@/lib/search/docs-search';
import type { DocsSource } from '@/lib/source';
import { toPageUrl } from '@/lib/to-page-url';
import type { VersionName } from '@/lib/versions';

const docsSearch = createDocsSearch({ changelogs: true });

/**
 * Read-only MCP route handlers (`list_pages`, `get_page`, `search`) for one docs version.
 * `search` ranks like the search dialog. In latest it also finds the package changelogs.
 * `get_page` also takes full URLs and `.md` links.
 */
export function createDocsMcpRoute(
  name: string,
  version: VersionName,
  source: DocsSource,
  llms: typeof docsLlms,
) {
  // Fumadocs' `search` tool passes no tag, so the version is set here.
  const search: SearchServer = {
    export: docsSearch.export,
    search: (query, options) => docsSearch.search(query, { ...options, tag: version }),
  };
  // Fumadocs' `get_page` only finds a page by its exact URL.
  const pages: DocsSource = Object.create(source, {
    getPageByUrl: { value: (url: string) => source.getPageByUrl(toPageUrl(url)) },
  });

  const handler = createMcpHandler(() => {
    const mcp = new McpServer(
      { name, version: '1.0.0' },
      // the tools never change, a stream to watch them would hold a serverless function open
      { capabilities: { tools: { listChanged: false } } },
    );

    registerSourceTools(mcp, pages, llms);
    registerSearchTool(mcp, search);

    return mcp;
  });

  const handle = (request: Request) => handler.fetch(request);
  return { GET: handle, POST: handle, DELETE: handle };
}
