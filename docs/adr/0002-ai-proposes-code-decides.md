---
status: accepted
date: 2026-12-22
---

# AI proposes, code decides

The AI reads messages and asks for changes from a fixed list. Ordinary code checks each request, updates records and sends replies. Anyone in the group can write to the bot, so it must not be possible to talk it into approving something or inventing a status.

## Consequences

- An approver's reply is handled entirely in code, by checking their account. The AI is not involved.
- Tracking and approvals keep working when no AI is available.
- Every new ability needs a new tool and a check in code. The bot can't improvise.
