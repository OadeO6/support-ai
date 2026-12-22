# Where we are

Updated 2026-12-22. Read this first if you are picking the project up in a new session.

## State

- **Design:** agreed in conversation with the project owner. What is settled is marked **Agreed** in the docs, and the rest **Proposed**.
- **Built and tested with a pretend AI:** issue board, accounts and projects, people, interfaces, knowledge and issue memory, wake-ups, PDFs and images, and the [engine](architecture/engine.md). Run `npm test`.
- **Not yet tried with a real AI.** `npm run try` is ready and needs a key in `~/.config/support-assistant/env`. A [free one](providers/free-for-testing.md) is enough for made-up tests. `./support login` signs in to [ChatGPT](providers/chatgpt.md) instead. Which model to use is undecided until then.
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

1. Play the camp's examples with a real AI, compare models, and correct the instructions and engine until it behaves as expected.
2. Then the simulator, designed in Figma first. The rest is in the [build order](todo/README.md#build-order).
