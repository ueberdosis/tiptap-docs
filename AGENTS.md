# Tiptap docs

The Tiptap documentation, built with Fumadocs. Served at tiptap.dev/docs.

## Content

| Version | Folder         | URL        | What may change                       |
| ------- | -------------- | ---------- | ------------------------------------- |
| Latest  | `content/docs` | `/docs`    | Anything                              |
| v2      | `content/v2`   | `/docs/v2` | Only fixes of wrong or broken content |

New content goes to latest only.

### Labels

- Tag a page in its frontmatter (`start`, `team`, `addon`, `restricted`, `mit`; `alpha`, `beta`, `deprecated`).
- The sidebar shows one grey label per entry, in this order: Deprecated, Paid, New. Paid stands for any plan, add-on or the pilot program; the page header names which. Open source stays unlabeled, except an open source entry inside a group labeled Paid, which gets "Open source" so it does not read as paid. Alpha and Beta show in the page header, not in the sidebar.
- "New" carries a date and goes away after 90 days. In frontmatter, `- type: new` with `since: '2026-10-01'`. In a sidebar, `newSince: '2026-10-01'` on the entry.

### Search keywords

`keywords` in the frontmatter lists other words readers search for, for example `keywords: [accordion, collapsible]` on the Details page.

- Add a word when readers use it and the search doesn't show the page first. Names from other editors and old names are typical.
- Put it on the one page that answers it. Two pages can share a word when both do.
- Skip a word that is the whole title, with or without "extension", "command", "node", "mark" or "utility" at the end. `table` finds "Table extension" first without a keyword.
- A word from a longer title can be a keyword when the search doesn't show the page first, such as `install` on "Install the Editor".
- Skip a joined title typed as separate words: `font size` finds "FontSize extension". The other way round needs a keyword, such as `nodeviews` on "Create a custom node view".
- Spell it right. The search forgives no typos.
- Latest only. Check it with `pnpm test:search`.

### Table of contents depth

`tocDepth` in the frontmatter sets the deepest heading level "On this page" lists, for example `tocDepth: 2` hides every `###` and below. The headings and their links stay.

Use it on API reference pages where repeated subheadings such as Parameters and Returns bury the names of the functions, commands or types. Pick the level so each entry left names a real thing. Skip pages whose subheadings are distinct.

### REST API endpoints

`<OpenAPIPage>` shows endpoints from an OpenAPI file in Fumadocs' API view.

1. Put the file in `content/openapi/` and add it to `documents` in `src/lib/openapi.ts`. This repository is public, so remove internal endpoints and notes from the file first.
2. Write a heading for each endpoint, then the component with that endpoint:

```mdx
## Get a document

<OpenAPIPage document="my-api" operations={[{ path: '/api/documents/{name}', method: 'get' }]} />
```

The page and its Markdown version contain only the listed endpoints and the schemas they use. The build doesn't check them: if the file doesn't have one, the page shows an error when it is opened. Open each page you change.

## Fumadocs first

The site stays on native Fumadocs. Use its components and layouts directly. Change them only through what Fumadocs offers: props, `className`, slots. For how the site looks and the order of these options, follow `.agents/skills/tiptap-docs-ui/SKILL.md`.

## Custom work needs approval

### Needs approval before you build it

- A new component file in `src/components/`, or a new entry in `src/components/mdx.tsx`
- A new layout or slot, or a change to how `DocsLayout` or `DocsPage` are put together
- A Fumadocs file copied with `fumadocs customize`
- A new frontmatter field in `src/lib/page-schema.ts`
- A new remark or rehype plugin, a new route, or a change to `next.config.mjs`, search or analytics
- A new dependency

### No approval needed

- Content changes that use the existing components
- Props and `className` on Fumadocs components
- Bug fixes in existing components that keep their props
- A new value in an existing list, for example a label type

### Never allowed

- CSS that targets Fumadocs class names or DOM structure
- Wrappers that only pass props through, and compatibility layers
- Hex colors or Tailwind palette colors

### How to ask

1. Stop before you write code.
2. Look for what already exists: Fumadocs first, then `src/components`.
3. Propose the native solution and say how close it gets to the request.
4. If it doesn't fit, propose the custom solution and list the files it touches.
5. Wait for a maintainer's approval. An agent gets it from the person in the chat. A contributor gets it in a GitHub issue.

## Rules

- Branch from `main` and open a pull request into `main`. A merge to `main` deploys production. Never push to `main`. Don't touch other branches.
- Name branches and write pull requests as described in `CONTRIBUTING.md`.
- This repository is public. Never commit secrets, env files, internal links, ticket IDs or internal notes. This includes commit messages and pull requests.
- Local and preview builds must never send production analytics or feedback.

## Before a pull request

Run:

```bash
pnpm lint
pnpm types:check
pnpm build
```

Also run `pnpm test:search` when you change search. In the pull request, name only the checks you didn't run, and why. Don't list checks that passed.

## Writing

Keep code comments, docs, commits and pull requests plain, short and direct.
