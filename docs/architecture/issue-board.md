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

- **The bot never overwrites people.** Each paragraph of the description keeps its writer. The bot's version is refused if a person's words are missing or changed. It can't change or remove a detail that a person set or confirmed, unless the team says so. Ticking someone off a checklist doesn't count as rewriting.
- **A missing detail is one thing.** It is awaited under its label, and that ends when a detail with that label is set. So the two can't disagree.
- **Anything else that is awaited ends when the team says so.** The same words can be awaited from two people, and those are two entries. An approval stays one whatever it is called.
- **How often someone was asked** is counted from the log, for each entry, and only when a message asked for exactly that.
- **Names are written one way.** "camp id" and "camp_id" become the "Camp ID" the project already uses. Names that only look alike, such as "Camp IDs", "Payment ref" or "Amount ($)" beside "Amount (₦)", are never merged by code. The bot is asked to think again.
- **Each detail and each wait has its own log entry.** Undo takes back everything that was saved together, and leaves later changes alone.
- **Closing a duplicate** gives its details and files to the original. Where both have a detail, the original's stays.

## Announcements

`issue created`, `issue changed` with what changed, `issue resolved`, `issue closed`, `issue reopened`, `note added`, `file added`

Other modules react to these: the scheduler sets or cancels follow-ups, knowledge updates the issue memory, and interfaces tells people in the chat. The board doesn't know who is listening.

## Preventing mistakes

- **No repeats:** the same message, person and kind of issue give the issue that is already there. For a second problem of the same kind in one message, the agent has to say so.
- **No overwriting:** the description and labels are given back whole. If someone changed the issue since the agent read it, that is refused, and it sees what the issue says now.
- **"Refused" means nothing was saved.** If only a part couldn't be added, such as the line about a file, the agent is told that the rest is saved.
- **Undo** adds a reversing change and keeps the history. It can't unsend a message.
- **Private notes** are marked as team only. The agent can act on them but not repeat them to submitters.

## How others do it

Checked 2026-12-22.

- [Hermes's board](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/kanban.md) has separate boards per project. Agents use tools and people use a dashboard or commands, all through one shared layer. We follow this, but its tasks are meant to be carried out by AI agents, so its statuses don't suit us.
- [Zendesk](https://support.zendesk.com/hc/en-us/articles/8263915942938-About-the-ticket-lifecycle-and-ticket-statuses) uses statuses for waiting (pending and on hold) and reopens a solved ticket when the person replies. We copy the reopening, but use blockers for waiting, since one issue can wait on several people.
- Zendesk also links many reports to [one main problem](https://support.zendesk.com/hc/en-us/articles/4408835103898-Working-with-problem-and-incident-tickets) and solves them together. We copy the linking, but ask before resolving them all.
