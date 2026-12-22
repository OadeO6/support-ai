# Issue board module

**Agreed:** the board stands on its own. The agent uses it through tools, and people use it through the [dashboard](../product/issue-board/README.md). ([ADR 0007](../adr/0007-separate-modules-in-one-application.md))

**Proposed**

```
Agent tools ──┐
Dashboard ────┼── Board functions ── checks ── data + log ── announcements
Scheduler ────┘
```

Every change goes through the same functions, so the same checks apply no matter where it came from. The board knows nothing about the AI or any chat app.

## Functions

| Group | Functions |
|---|---|
| **Issues** | create, get, search, update details, change status, reopen |
| **People** | assign, pick, add helper, set people affected, mark a person as sorted |
| **Blockers** | add, clear, list by person |
| **Links** | mark duplicate, link to a main issue, mark similar, split |
| **Files and notes** | attach file, add private note |
| **History** | read log, undo |

Every change says who asked for it, who carried it out (a person or the bot), and which message or screen it came from. The change and its [log](../product/issue-board/log.md) entry are saved together or not at all.

## Announcements

`issue created`, `issue changed`, `blocker added`, `blocker cleared`, `issue resolved`, `issue reopened`

Other modules react to these: the scheduler sets or cancels follow-ups, knowledge updates the issue memory, and interfaces tells people in the chat. The board doesn't know who is listening.

## Preventing mistakes

- **No repeats:** each request carries a unique key, so handling the same message twice doesn't open two issues.
- **No overwriting:** if someone changed an issue since it was read, the later change is checked again against the new version. The agent rereads and decides again.
- **Undo** adds a reversing change and keeps the history. It can't unsend a message.
- **Private notes** are marked as team only. The agent can act on them but not repeat them to submitters.

## How others do it

Checked 2026-12-22.

- [Hermes's board](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/kanban.md) has separate boards per project. Agents use tools and people use a dashboard or commands, all through one shared layer. We follow this, but its tasks are meant to be carried out by AI agents, so its statuses don't suit us.
- [Zendesk](https://support.zendesk.com/hc/en-us/articles/8263915942938-About-the-ticket-lifecycle-and-ticket-statuses) uses statuses for waiting (pending and on hold) and reopens a solved ticket when the person replies. We copy the reopening, but use blockers for waiting, since one issue can wait on several people.
- Zendesk also links many reports to [one main problem](https://support.zendesk.com/hc/en-us/articles/4408835103898-Working-with-problem-and-incident-tickets) and solves them together. We copy the linking, but ask before resolving them all.
