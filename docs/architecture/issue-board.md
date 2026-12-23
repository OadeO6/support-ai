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
| **Issues** | create, get, search, update, reopen |
| **What an update can change** | title, description, labels, details, what it waits for, status, assignee, helpers, approval, urgent, resolution |
| **Files and notes** | attach a file, say in one line what is in it, add a private note |
| **Names in use** | labels and detail labels, most used first |
| **History** | read the log, undo |

Every change says who asked for it, who carried it out (a person or the bot), and which message or screen it came from. The change and its [log](../product/issue-board/log.md) entry are saved together or not at all.

## What code makes sure of

- **The bot never overwrites people.** Each paragraph of the description keeps its writer. The bot's version is refused if a person's words are missing or changed. It can't change or remove a detail that a person set, unless the team says so. Ticking someone off a checklist doesn't count as rewriting.
- **A missing detail is one thing.** It is awaited under its label, and that ends when a detail with that label is set. So the two can't disagree.
- **How often someone was asked** is counted from the log, never by the AI.
- **Names are written one way.** "Camp IDs", "camp id" and "camp_id" become what the project already uses. For names that only look alike, such as "Payment ref", the bot is asked to think again.
- **Each detail and each wait has its own log entry**, so one can be undone without touching the rest.

## Announcements

`issue created`, `issue changed` with what changed, `issue resolved`, `issue closed`, `issue reopened`, `note added`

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
