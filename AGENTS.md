# Tiptap docs

The Tiptap documentation, built with Fumadocs. Served at tiptap.dev/docs.

## Content

| Version | Folder         | URL        |
| ------- | -------------- | ---------- |
| Latest  | `content/docs` | `/docs`    |
| v2      | `content/v2`   | `/docs/v2` |

## Fumadocs first

- Use native Fumadocs components and layouts directly.
- Don't write wrappers that only pass props through. Don't build compatibility layers.
- For how the site looks and how to change Fumadocs, follow `.agents/skills/tiptap-docs-ui/SKILL.md`.

## Custom work needs approval

Custom components, layouts and behavior need a human's approval before you build them.

1. First propose how to solve it with native Fumadocs, even if the result differs a little from the request.
2. If that doesn't work, propose the custom solution and wait for approval.

## Rules

- Don't add dependencies without approval.
- Branch from `main` and open a pull request into `main`. A merge to `main` deploys production. Never push to `main`. Don't touch other branches.
- This repository is public. Never commit secrets, env files, internal links, ticket IDs or internal notes. This includes commit messages and pull requests.
- Local and preview builds must never send production analytics or feedback.

## Before a pull request

Run:

```bash
pnpm lint
pnpm types:check
pnpm build
```

Also run `pnpm test:search` when you change search. Report any check you didn't run, and why.

## Writing

Keep code comments, docs, commits and pull requests plain, short and direct.
