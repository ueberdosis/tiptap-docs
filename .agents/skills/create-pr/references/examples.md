# Example pull requests

These sample descriptions use public Tiptap Docs diffs. The verification bullets report what the diffs show.

## Fix two links in the AI engineering guide

Based on [Tiptap Docs #1263](https://github.com/ueberdosis/tiptap-docs/pull/1263).

This example shows an agent updating the description of a human-created PR.

### Why

- The AI engineering guide uses outdated URLs for its two Mistral model recommendations.

### Expected Behavior

- Readers can follow the Mistral Large 4 and Mistral Small 4 links to their model pages.

### Verification

- Checked the [two updated URLs in the guide](https://github.com/ueberdosis/tiptap-docs/blob/aad8dacdf0df6cb10bd7c92b8ff8325a1905ef1c/src/content/ai/ai-toolkit/client/advanced-guides/ai-engineering.mdx#L27-L39).
- The destinations still need a live check.

AI helped update the PR description.

## Make page header tags explicit

Based on [Tiptap Docs #1267](https://github.com/ueberdosis/tiptap-docs/pull/1267).

### Why

- The page header hides some combinations of tags. Authors cannot tell which tags readers will see by reading the frontmatter alone.

### Expected Behavior

- The header renders the tags it receives, with the existing expiration rule for New tags. The deprecated agent, changes, and suggestion pages drop their stale Beta tags in frontmatter.

### Review

- [`src/components/PageHeader.tsx:L159-L168`](https://github.com/ueberdosis/tiptap-docs/blob/b5cf727fe1d2e96627c4eeac653b4d28d961e1d3/src/components/PageHeader.tsx#L159-L168). Should docs authors be responsible for avoiding conflicting status or plan tags? The header now renders combinations it previously hid. A maintainer needs to decide which combinations readers should see.

### Verification

- Checked that the diff removes the conflict filters, keeps New tag expiration, and removes the Beta tags from six deprecated pages.
- The rendered page headers still need a browser check.

This PR was created by an AI Agent. AI drafted the description.
