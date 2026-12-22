# Issue log

**Agreed:** every issue has a log of everything that happens to it, whether the AI or a person made the change.

**Proposed**

## What is recorded

| Field | Example |
|---|---|
| **When** | 10:09, 22 December |
| **Who did it** | Bot, a named person, or the system |
| **On whose word** | Team lead |
| **What changed** | Assignee: nobody → Tunde |
| **Where it came from** | Message m879 in the team group, or the dashboard |

## Which events

- Opened, resolved, closed, reopened
- Details, title or type changed
- Assigned, handed over, helper added
- Tags and blockers added, cleared or marked approved
- Files added
- Messages the bot sent about the issue, and questions it asked
- Items in the [issue memory](issue-memory.md) added, replaced or closed
- Links to other issues
- Corrections and undos

## Example

> 10:02 **Bot** opened this from Ada's message
> 10:05 **Bot** added area council: Ikeja, from Ada's reply
> 10:07 **Bot** linked #031 as similar
> 10:09 **Bot** set assignee: nobody → Tunde, on the team lead's word
> 11:20 **Tunde** changed status: in progress → resolved, on the dashboard

## Rules

- **Code writes the log, not the AI.** The entry is saved together with the change, so no change can happen without one, and the AI can't forget or misreport it.
- Entries are never edited or deleted. A correction adds a new one.
- The issue page shows the main events first, with an option to see everything.
- The AI doesn't read the log by default. It can look things up there when the memory isn't enough.
