# Engine

How the bot's main engine works, as built. The reasons are in [agent.md](agent.md), [memory.md](memory.md) and [waking-up.md](waking-up.md).

## One run

1. Something happens in a registered chat, or a wake-up is due. The engine waits about 4 seconds for the chat to go still, 15 at most, so a burst of messages is read together.
2. It gathers what matters now: the instructions, project memory, this chat's memory, what it knows about the people taking part, the issues involved with their memory, the playbooks for those kinds of issue, a line for every other open issue, and new files.
3. The AI looks things up and acts through tools, or stays quiet. A run stops after 14 steps.
4. It ends with a private note saying what it did and why. The run is saved, so the admin can [ask why](../product/asking-why.md).

## What code guarantees

| Guarantee | How |
|---|---|
| Only registered chats of published projects are read or written, apart from the terminal | Checked where messages enter and leave |
| Whose word a change rests on | Taken from the stored message or reaction, never from the AI |
| Every action names the words behind it | The AI points to a paragraph (§3), rule (R4), playbook or memory item. A made-up one is refused, and the words are kept with the action, so a record stays true after the text has changed. "judgement" is allowed and shows in the record |
| Nobody can fake a message, a name or a team member | Typed text is flattened to one line, and names are cleaned |
| A wake-up that is no longer needed costs nothing | Checked before the AI is called |
| How often it has asked | Counted from the log, for each thing that is awaited |
| What someone takes back on a page is never news | The bot hears of a change there after 12 seconds, when Undo is over, and then only how it stands |
| Internal IDs don't reach people | Such messages are refused |
| At most 5 messages in one run | Further ones are refused |

## Learning, as built

The design is in [learning](../product/learning.md), [playbooks](../product/playbooks.md) and [memory](memory.md).

- **While working:** the AI saves to the right place with one tool, `learn`. It fixes or closes single items and never rewrites a memory.
- **Looking back:** 5 minutes after an issue is resolved, reopened or closed (not for duplicates), and once a day at the time in the settings, if anything happened. It runs only when no chat needs the bot. It can change memory, leave a question for a team member, or tell the admin about their instructions. It can't write in a chat or touch the board.

| What code makes sure of | How |
|---|---|
| Only the team changes how it works | The source message must be a team member's. A finished issue may only show causes, checks, mistakes and usual handlers |
| Risky things wait | Anything that loosens a permission, moves money or reveals details needs a yes from the admin, or from those named under "May agree to risky learning" in the settings. Code asks for it, quoting what was said |
| The team knows | Code posts what was learned in the interface chosen for it. Notes on causes and small clarifications are not posted |
| The newest word wins | Something dropped or changed can't be learned again from an older message |
| Nobody is the usual handler after one case | Two issues of that kind are needed, unless the team says so |
| Memory stays small | Each level has a limit. A full one refuses more until something is let go |
| Each memory stays in its place | One chat's memory can't be read or searched from another |
| Notices end | They disappear at their end time |
| Nothing is lost | Replaced items are kept, and can be put back |

## The terminal

Every project's admin has a [terminal](../product/interfaces.md#web-and-terminal). This is the real system, not a test, and everything is kept in `data/`, outside git.

The [command line](command-line.md) opens it: `support` on its own.

- It has its own [adapter](chat-adapters.md). The same engine, memory and rules apply as in any chat.
- In a private chat the bot always answers. In a group it may stay quiet.
- It can do what the admin asks: update issues, write in another chat, remember, remind. It can't change the instructions people wrote by itself, but it can [work out a change with the admin](#working-out-instructions).
- The bot runs only while this window is open, until it [runs as a service](../todo/README.md#6-running-it-for-real). Reminders that came due while it was closed arrive when it is opened. Only one copy can run on the same data.

## The admin's texts

What they are is in [instructions](../product/instructions/README.md). As built:

- Each is a document in the database, with its older versions. Its place is a path, such as `interfaces/support-group/rules.md`.
- Each paragraph has a mark (§1, §2...), which it keeps for as long as its words stay the same. So a mark in an older conversation never points to other words, and it means the same in every interface. Only the AI sees them, and a message containing one is refused.
- Rules are numbered by code when they are saved. A number is never used for another rule, even after the first one is gone.
- Settings are lines such as "Quiet hours: 10pm to 7am", in `settings.md`. They are part of the draft and the versions like the texts.

When someone corrects the bot, `learn` looks up what its last action on that issue rested on. If those are the admin's words, it answers with them, because learning wouldn't change anything. The bot then works out a change with the admin, or tells them in their own chat if someone else made the correction.

## Working out instructions

The design is in [writing with the bot](../product/instructions/writing-with-the-bot.md). How to hold the conversation is in the skill, `skills/write-instructions/`.

Each project has at most one draft, kept apart from the instructions in effect. It holds the documents that would change, what was assumed, and the bot's notes on what the admin wants. The bot always sees where the draft stands, so work can stop and go on another day.

| What code makes sure of | How |
|---|---|
| The admin accepts exactly what they saw | Code writes out the changes, and remembers which message showed them. A yes counts only if it is the admin's own message, sent later, and neither the draft nor what it replaces has changed since |
| Only the admin, only privately | The tools exist only where the bot is alone with the admin: the terminal, their own private chat, and later the web |
| A hand edit is never lost | If the admin changes a text that the draft changes too, the draft is fitted onto it paragraph by paragraph. Where both changed the same one, their words stay and the bot is told |
| One change can be left out | The rest stays as shown, and the bot is told, so it doesn't propose it again |
| Showing it again stays short | After the first time, only what is different since they last saw it |
| Common mistakes are noticed | A rule that is too long, too many rules, someone named by their ID, an interface that isn't added. This is advice and doesn't block. A setting that code couldn't obey is refused |
| Nothing is lost | Accepting makes a new version. Older ones are kept |

## When the AI is unavailable

It moves to the next account and carries on from the same step. If none work, it tells the project's alert chat once, or the terminal if that chat can't be reached, stays silent elsewhere, tries again after 1, 5, 15 and then every 30 minutes, and says when it has caught up. No messages are lost.

## Trying it

- `support practice` lets you play Ada, the group lead or others in a made-up camp, and skip time. Nothing is kept.
- `support test` checks the code with a pretend AI.
- `support try` plays the [camp's examples](../first-version/camp/examples.md) with a real AI, skipping the waiting. `support try learn` plays the learning stories, which run over several days, `support try owner` the owner's questions, `support try corrections` being corrected and a business that isn't a camp, and `support try interviews` working out instructions with an admin played by another AI, which holds back what it isn't asked about. `support try 4 5 --details` plays only those and shows each step. `--model provider/model` compares models.
- Accounts are [connected](../providers/connecting.md) with `support login`.
