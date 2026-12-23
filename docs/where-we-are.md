# Where we are

Updated 2026-12-23. Read this first if you are picking the project up in a new session.

## State

- **Design:** agreed in conversation with the project owner. What is settled is marked **Agreed** in the docs, and the rest **Proposed**.
- **Built and tested with a pretend AI:** issue board, accounts and projects, people, interfaces, knowledge and issue memory, wake-ups, PDFs and images, and the [engine](architecture/engine.md). Run `npm test`.
- **Tried with a real AI**, `openai-codex/gpt-6.2-sol`, on 2026-12-22. The 15 camp examples passed 40 of 40 checks in three rounds. The learning stories passed 64 of 64, 63 of 64 and then 74 of 74, after the one failure was fixed and stories were added. `support try` and `support try learn` repeat this, and `support practice` lets you play people in a made-up camp. AI accounts are connected with [`support login`](providers/connecting.md).
- **Memory and learning** are built as designed. See [engine](architecture/engine.md#learning-as-built).
- **The terminal:** every project has one, where its admin talks to the real bot with `support chat`. It is not a simulation. See [command line](architecture/command-line.md).
- **Writing instructions together:** in the terminal, the bot works out with the admin how it should behave, and writes a draft that takes effect only when they accept it. See [engine](architecture/engine.md#working-out-instructions).
- **To repeat:** `support try`, `try learn` and `try owner`, once the ChatGPT allowance is back. It ran out while checking the terminal, which every chat's instructions now mention.
- **Being changed since 2026-12-23:** the owner rejected the first dashboard designs. Instructions are now [plain text](product/instructions/README.md), and issues have [free details](product/issue-board/issue.md). Both are built. The [todo](todo/README.md#4-instructions-as-text-flexible-issues-and-the-web-interface) says how far the code is.
- **Two sessions work on this:** the design session draws in Figma, and the main session does the documents and code. Each asks the other before changing what they share.
- **The dashboard:** signing in, projects and the Issues pages are built. Start them with `support web`. The other pages are [drawn](product/dashboard-design.md) and come next. Work goes on in the branches `build` and `design`, and [work/](work/README.md) says where each stands.
- **Not built:** simulator, WhatsApp connection, learning from an exported chat or document.
- **Set up:** Node 24 in `.tools/node`, for this project only (put it first in `PATH`). Git is local to this server, with no remote.

## Important to know

- **Remind the owner before shipping:** which AI accounts and models are allowed must be decided and enforced. Personal logins are for development only. See [legal](todo/legal.md#before-shipping-which-ai-accounts-and-models-are-allowed).
- The camp is happening now, so speed matters.
- Behaviour belongs in a project's [instruction set](product/instructions/README.md), not in code.
- Everything must work with more than one chat app. WhatsApp comes first, through the [simulator](architecture/simulator.md).
- The owner wants groundwork finished in one session before splitting work between sessions. A forked session named `issue-board` was started and stopped before writing anything.
- **One area at a time, done well.** The engine is finished and tested before anything else starts.
- **Web pages are designed first**, in the owner's Figma. On 2026-12-23 they said to start building from the new drawings. The dashboard has [its own file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706), given on 2026-12-23, and its [brief](product/dashboard-design.md). An [earlier file](https://www.figma.com/design/MmlFjnXHKEIBw2BdlfpeAI/Untitled) was given for web designs in general.
- Follow Hermes's approach where it fits. Provider terms are handled later.

## Next

The full outline and order are in [todo/](todo/README.md).
