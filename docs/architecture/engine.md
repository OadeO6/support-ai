# Engine

How the bot's main engine works, as built. The reasons are in [agent.md](agent.md), [memory.md](memory.md) and [waking-up.md](waking-up.md).

## One run

1. Something happens in a registered chat, or a wake-up is due. The engine waits about 4 seconds for the chat to go still, 15 at most, so a burst of messages is read together.
2. It gathers what matters now: the instructions, project memory, this chat's memory, what it knows about the people taking part, the issues involved with their memory, the playbooks for those kinds of issue, a line for every other open issue, and new files.
3. The AI looks things up and acts through tools, or stays quiet. A run stops after 14 steps.
4. It ends with a private note saying what it did and why. The run is saved for the [inspector](../product/inspector.md).

## What code guarantees

| Guarantee | How |
|---|---|
| Only registered chats of published projects are read or written, apart from the terminal | Checked where messages enter and leave |
| Whose word a change rests on | Taken from the stored message or reaction, never from the AI |
| Every action names a rule, lesson or playbook | A made-up one is refused. "judgement" is allowed and shows in the record |
| Nobody can fake a message, a name or a team member | Typed text is flattened to one line, and names are cleaned |
| A wake-up that is no longer needed costs nothing | Checked before the AI is called |
| How often it has asked | Counted from the log |
| Internal IDs don't reach people | Such messages are refused |
| At most 5 messages in one run | Further ones are refused |

## Learning, as built

The design is in [learning](../product/learning.md), [playbooks](../product/playbooks.md) and [memory](memory.md).

- **While working:** the AI saves to the right place with one tool, `learn`. It fixes or closes single items and never rewrites a memory.
- **Looking back:** 5 minutes after an issue is resolved, reopened or closed (not for duplicates), and once a night at the time in `look_back`, if anything happened. It runs only when no chat needs the bot. It can change memory, leave a question for a team member, or tell the admin about their instructions. It can't write in a chat or touch the board.

| What code makes sure of | How |
|---|---|
| Only the team changes how it works | The source message must be a team member's. A finished issue may only show causes, checks, mistakes and usual handlers |
| Risky things wait | Anything that loosens a permission, moves money or reveals details needs a yes from the admin, or from those named in `confirms_risky`. Code asks for it, quoting what was said |
| The team knows | Code posts what was learned in the `tell_learning` chat. Notes on causes and small clarifications are not posted |
| The newest word wins | Something dropped or changed can't be learned again from an older message |
| Nobody is the usual handler after one case | Two issues of that kind are needed, unless the team says so |
| Memory stays small | Each level has a limit. A full one refuses more until something is let go |
| Each memory stays in its place | One chat's memory can't be read or searched from another |
| Notices end | They disappear at their end time |
| Nothing is lost | Replaced items are kept, and can be put back |

## The terminal

Every project's admin has a [terminal](../product/interfaces.md#the-terminal). This is the real system, not a test, and everything is kept in `data/`, outside git.

| Command | What it does |
|---|---|
| `./support chat` | Opens the terminal. The first time, it asks a few questions and creates the project. With several projects, it asks which |
| `./support chat camp` | Opens the terminal of the project called Camp |
| `./support chat camp "what is still open?"` | Asks one thing |
| `./support new` | Creates another project |

- It has its own [adapter](chat-adapters.md). The same engine, memory and rules apply as in any chat.
- In a private chat the bot always answers. In a group it may stay quiet.
- It can do what the admin asks: update issues, write in another chat, remember, remind. It can't change the instructions people wrote, and says where to change them.
- The bot runs only while this window is open, until it [runs as a service](../todo/README.md#6-running-it-for-real). Reminders that came due while it was closed arrive when it is opened. Only one copy can run on the same data.

## When the AI is unavailable

It moves to the next account and carries on from the same step. If none work, it tells the project's alert chat once, or the terminal if that chat can't be reached, stays silent elsewhere, tries again after 1, 5, 15 and then every 30 minutes, and says when it has caught up. No messages are lost.

## Trying it

- `./support practice` lets you play Ada, the group lead or others in a made-up camp, and skip time. Nothing is kept.
- `./support test` checks the code with a pretend AI.
- `./support try` plays the [camp's examples](../../templates/camp/interfaces/support-group/examples.md) with a real AI, skipping the waiting. `./support try learn` plays the learning stories, which run over several days, and `./support try owner` the owner's questions. `./support try 4 5 --details` plays only those and shows each step. `--model provider/model` compares models.
- Accounts are [connected](../providers/connecting.md) with `./support login`.
