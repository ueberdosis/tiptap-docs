# Tiptap Documentation

Welcome to the official documentation for all Tiptap products! Here, you'll find comprehensive guides, detailed examples, and in-depth documentation covering everything you need to know about our offerings.

## Available Documentation

Our documentation includes resources for all our major products:

- **Editor**: Learn how to integrate, customize, and extend the Tiptap editor.
- **Collaboration**: Find out how to enable real-time collaboration features in your projects.
- **Document AI**: Discover how to leverage AI for document processing and automation.
- **Comments**: Implement and manage a robust commenting system.

Explore the full documentation at [tiptap.dev](https://tiptap.dev/docs).

## Contributing

We greatly appreciate and encourage contributions from the community. If you're interested in contributing to our documentation, please make sure to read and follow our [contributing guidelines](CONTRIBUTING.md). Your efforts help us improve and keep our documentation up to date, ensuring that everyone has access to the best resources possible.

Thank you for being a part of the Tiptap community!

## Package changelogs

`pnpm changelogs` fetches `packages/*/CHANGELOG.md` from `ueberdosis/tiptap` and `ueberdosis/tiptap-pro` (branch `main`) and writes one page per package to `.changelogs/`. The pages appear at `/docs/resources/changelog/<package>`.

- `pnpm build` runs it first. `pnpm dev` does not, so run `pnpm changelogs` once before `pnpm dev`.
- It reads `GITHUB_TOKEN` from the environment or from `.env.local`. The token needs read access to `ueberdosis/tiptap-pro`. Without it, the step prints a warning and fetches nothing. The site then has no package changelog pages.
- `.changelogs/` is generated and gitignored. Do not edit it.

## License

This project is licensed under the [Tiptap Documentation Software License](LICENSE) license. This applies to all files except those in the `content/` directory, which contains the documentation content. The documentation content is licensed under the [MIT](LICENSE-DOCS) license.
