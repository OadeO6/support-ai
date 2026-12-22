# Where we are

Updated 2026-12-22. Read this first if you are picking the project up in a new session.

## State

- **Design:** agreed in conversation with the project owner. What is settled is marked **Agreed** in the docs, and the rest **Proposed**.
- **Code:** only a small base exists: `src/shared/` (database, change records), `src/projects/api.ts` and `src/board/api.ts` (the agreed board functions). No feature works yet.
- **Set up:** Node 24 in `.tools/node`, for this project only. Libraries are installed. There is no git repository, so files have no backup.
- **Not set up:** an OpenCode Go key, a WhatsApp number, a public web address.

## Important to know

- The camp is happening now, so speed matters.
- Behaviour belongs in a project's [instruction set](product/instructions/README.md), not in code.
- Everything must work with more than one chat app. WhatsApp comes first, through the [simulator](architecture/simulator.md).
- The owner wants groundwork finished in one session before splitting work between sessions. A forked session named `issue-board` was started and stopped before writing anything.
- Follow Hermes's approach where it fits. Provider terms are handled later.

## Next

The [build order](todo/README.md#build-order), after the owner confirms the design.
