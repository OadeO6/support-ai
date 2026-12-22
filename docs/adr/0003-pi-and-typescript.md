---
status: accepted
date: 2026-12-22
---

# Build on Pi's AI library, in TypeScript

We use `@earendil-works/pi-ai` for model calls and account logins, and write our own small layer for issues and rules. Pi supports OpenCode Go, ChatGPT login and many other accounts, and renews logins itself, without bringing a whole assistant along. Baileys, the likely WhatsApp library, is also TypeScript.

This replaces an earlier plan to use Python and Pydantic AI. The full comparison is in [harness-options.md](../research/harness-options.md).

## Considered options

- **Hermes.** Has the accounts and chat apps ready, but is a full general assistant. We would still build issues and approvals.
- **Pydantic AI.** Has ChatGPT login, but leaves more of the account support to us.
- **OpenCode SDK.** Built around coding sessions.

## Consequences

- We build login storage, account switching and the chat adapters ourselves.
- Pi does not cover every login Hermes has. MiniMax account login and Nous Portal are missing.
- Pi changes quickly, so pin its version. Use the `@earendil-works` package; `@mariozechner/pi-ai` is deprecated.
