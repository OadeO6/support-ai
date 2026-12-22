---
status: accepted
date: 2026-12-22
---

# Projects isolate everything, and chats must be registered

The application holds projects, and everything about one team or event belongs to its project: interfaces, people, issues, rules and learning. Projects can't see each other by default. The bot reads and writes only in chats registered as interfaces of a project, and code enforces this.

We do this from the start, even with one project, because adding isolation later would touch every record and every query.

## Considered options

- **Build only for the camp, and generalise later.** Quicker at first, but hard to undo.
- **Install a separate copy for each project.** Strong isolation, but each copy needs its own running, updates and AI logins.

## Consequences

- Every record carries its project, and code, not the AI, sets which project a run uses.
- A mistake in registration makes the bot silent, not talkative in the wrong place.
- Nobody can message the bot privately until that chat is registered, including submitters.
- AI account limits are shared, so a busy project could use up the allowance for others.
