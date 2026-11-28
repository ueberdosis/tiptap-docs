---
name: create-pr
description: Draft, open, or update a public Tiptap Docs pull request using the agent template, the actual diff, and verified docs or site behavior.
---

# Write a pull request

Read the [agent template](../../../.github/PULL_REQUEST_TEMPLATE/agent.md) and keep its heading order. Follow [CONTRIBUTING.md](../../../CONTRIBUTING.md#choose-a-pull-request-template) for submission and review. For an update, read the current body and reviews. Keep useful author notes and public links.

See the [examples](references/examples.md) for a small link correction and a site change that needs a maintainer's decision.

## Understand the change

1. Confirm the base and head. Read the diff, including local changes intended for the PR, and check the relevant pages, source, and tests.
2. Describe who is affected and what they should see or be able to do after merge. For internal changes, describe the maintainer workflow or behavior that changes. Flag unresolved product or version questions in the draft.
3. For docs about a product change, check the behavior against the version the page covers. Use the public implementation PR, release, API source, or tests when available.

## Write the description

- Use a short title in sentence case and one point per bullet. Remove unused prompts and empty optional sections.
- Use public references throughout the title and body. Keep private links, IDs, titles, quotes, and customer details out of the PR. Use `Fixes` or `Closes` only for issues the PR resolves. For an issue in another repository, use its full public URL.
- Keep Review for material maintainer decisions. Start each item with a verified file and line range pinned to the PR head, or the base for removed text or code. Explain what the lines propose, what the maintainer needs to decide, and what automation cannot settle. Omit Review when there is no such decision.
- In Verification, report what you checked and what you observed. For rendered changes, open the affected page in a local or deployment preview and check the relevant navigation, links, examples, or embeds. For docs claims, check the applicable product source or tests. Attribute checks reported by CI or another person and state gaps that could affect merge.
- Apply [unslop](../unslop/SKILL.md). In a separate closing paragraph, say what AI helped with. Use "This PR was created by an AI Agent" only when an agent opened the PR. For a human-created PR, describe the AI assistance, such as drafting the description or revising the changes.

## Open or update the PR

Before pushing, follow the local review steps in [AGENTS.md](../../../AGENTS.md#before-pushing-a-pull-request). When authorized, check for an existing PR, then pass the completed description to `gh pr create` or `gh pr edit` with `--body-file`. Use a draft for open tradeoffs. Verify the published body and head, then return the URL.

Check whether an independent agent review has been queued. If one is needed, ask a maintainer to arrange it or, when authorized, request the reviewer they use. Keep independent findings in the review and refresh affected evidence and line links after material changes. Follow the [merge policy](../../../CONTRIBUTING.md#reviewing-and-merging-the-pr).
