---
status: accepted
date: 2026-12-22
---

# Judgement in plain words, code for a few hard limits

The bot understands people and situations from plain-language guidance, history and common sense, the way a new team member would. We don't write permission tables or fixed workflows into the application. Most changes to how it behaves are changes to documents, skills and lessons, not code.

Code keeps only the limits that must hold even if the AI is wrong or someone tries to trick it:

1. Only registered interfaces are read or written to.
2. A run can't reach another project.
3. Who is on the team is known by their account, not by what they claim. Only the team can teach the bot, assign issues or clear an approval tag.
4. Every change is logged and can be undone.

This narrows [ADR 0002](0002-ai-proposes-code-decides.md). Approval becomes a tag that the team clears, and no longer a workflow that code enforces.

## Considered options

- **A table of roles and permissions in code.** Predictable, but every new situation needs a code change, and it wastes what the AI is good at.
- **Leave everything to the AI.** Most flexible, but a submitter could talk it into something, and mistakes would be hard to trace.

## Consequences

- The bot will sometimes misjudge. Logs, undo and corrections matter more than preventing every mistake.
- Quality depends on good guidance and examples, so tests replay real conversations.
