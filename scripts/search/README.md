# Search ranking checks

`pnpm test:search <base URL>` runs the queries below against a running docs server, for example a local production build (`pnpm build && pnpm start`, then `pnpm test:search http://localhost:3000`). `--out <file>` also writes the results as JSON. The script exits with 1 when a test fails, a result is in the wrong version, or an expected page is missing.

| Set | Source                                                                                             | Passes when                                                                  |
| --- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| A   | `ranking-tests.json`, first taken from pull request 1131. Paths are latest pages without `/docs`.  | An expected page is in the top 3 pages. Anchors of the same page count once. |
| B   | `check-ranking.ts`: every area name of both sidebars, topic queries, a blank and a nonsense query. | Area names: the area's overview is first. Others: as printed per case.       |
| C   | The `keywords` in the frontmatter of every latest page.                                            | Every page with the keyword is in the top 3 pages.                           |

Four tests of set B are known to fail and don't fail the run, because the overview page does not contain the area's name: "Documentation" in latest and "Get started", "Home" and "Primitives" in v2.

Areas come from `src/lib/search/areas.ts`, the same rules the ranking uses. The ranking itself is in `src/lib/search/ranking.ts` and `src/lib/search/record-rank.ts`.

The ranking rules also have unit tests: `node --test src/lib/search/record-rank.test.ts`.
