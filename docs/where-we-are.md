# Where we are

Updated 2026-12-22. Read this first if you are picking the project up in a new session.

## State

- **Design:** agreed in conversation with the project owner. What is settled is marked **Agreed** in the docs, and the rest **Proposed**.
- **Built and tested with a pretend AI:** issue board, accounts and projects, people, interfaces, knowledge and issue memory, wake-ups, PDFs and images, and the [engine](architecture/engine.md). Run `npm test`.
- **Tried with a real AI:** all 40 checks in the 15 camp examples passed on `openai-codex/gpt-6.2-sol`, in one run on 2026-12-22. `gpt-6-luna` took about 30 seconds for each run, too slow to finish. `./support try` repeats this, and `./support chat` lets you talk to the bot yourself. AI accounts are connected with [`./support login`](providers/connecting.md).
- **Not built:** simulator, dashboard, inspector, WhatsApp connection, background learning from history.
- **Set up:** Node 24 in `.tools/node`, for this project only (put it first in `PATH`). Git is local to this server, with no remote.

## Important to know

- The camp is happening now, so speed matters.
- Behaviour belongs in a project's [instruction set](product/instructions/README.md), not in code.
- Everything must work with more than one chat app. WhatsApp comes first, through the [simulator](architecture/simulator.md).
- The owner wants groundwork finished in one session before splitting work between sessions. A forked session named `issue-board` was started and stopped before writing anything.
- **One area at a time, done well.** The engine is finished and tested before anything else starts.
- **Web pages are designed first.** Before building the simulator or dashboard, put the designs in the owner's [Figma file](https://www.figma.com/design/MmlFjnXHKEIBw2BdlfpeAI/Untitled) for approval. Not before the engine is done.
- Follow Hermes's approach where it fits. Provider terms are handled later.

## Next

The full outline and order are in [todo/](todo/README.md).
