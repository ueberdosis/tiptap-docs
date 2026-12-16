# Contributing

Thank you for helping improve the Tiptap docs.

The rules for writing pages and changing the site are in [AGENTS.md](AGENTS.md). They apply to people and AI agents alike. Read them before you start.

## Set up

1. [Fork the repository](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) and clone your fork.
2. Install the dependencies with `pnpm install`.
3. Start the docs with `pnpm dev` and open the page you change in your browser.

## Make a change

1. Create a branch from `main`:
   - `fix/<description>` for wrong or outdated content, typos and bugs in the site.
   - `feature/<description>` for new content and new site features.
2. Make your change. Follow [AGENTS.md](AGENTS.md).
3. Run the checks:

   ```bash
   pnpm lint
   pnpm types:check
   pnpm build
   ```

4. Commit with a short, clear message. We recommend [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/).

## Open a pull request

Open a pull request into `main`. In it:

- Say what you changed and why.
- If the change documents a change in the [Tiptap repository](https://github.com/ueberdosis/tiptap), link that pull request.
- Link related issues or discussions.
- Name only the checks you didn't run, and why. Don't list checks that passed.

A maintainer reviews it. A new component, a custom layout or a new dependency needs a maintainer's approval first. Open an issue to ask before you build one.

## Publishing

A merge to `main` publishes the docs. There are no versioned releases, so you don't need a changeset or a version bump.

## License

By contributing, you agree that your contributions are licensed under the same license as the project. See [LICENSE](LICENSE) and [LICENSE-DOCS](LICENSE-DOCS).
