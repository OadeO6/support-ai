# Issue board

The team's view of every issue, as our own dashboard application.

| File | Covers |
|---|---|
| [issue.md](issue.md) | What one issue contains |
| [log.md](log.md) | The record of everything that happens to it, by the AI or a person |
| [issue-memory.md](issue-memory.md) | The AI's compact, current memory of each issue |
| [lifecycle.md](lifecycle.md) | Statuses, blockers, assigning, closing and reopening |
| [related-issues.md](related-issues.md) | Duplicates, shared causes and issues about several people |
| [dashboard.md](dashboard.md) | The screens, and who can use them |

How it is built is in [architecture](../../architecture/issue-board.md).

**Agreed**

- Each project has its own board. The bot keeps it up to date from the conversation.
- It shows each issue's status, blockers and assignee, with a small log.
- Files are attached to their issue.
- The board is a module of its own. The agent works on it only through its tools, and people can use it without the agent.

**Two ways in, one set of data:** the team can work in the chat, on the board, or both. A change made in one shows in the other.

The rest of this folder is **proposed** unless marked otherwise.
