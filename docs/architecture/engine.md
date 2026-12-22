# Engine

How the bot's main engine works, as built. The reasons are in [agent.md](agent.md), [memory.md](memory.md) and [waking-up.md](waking-up.md).

## One run

1. Something happens in a registered chat, or a wake-up is due. The engine waits about 4 seconds for the chat to go still, 15 at most, so a burst of messages is read together.
2. It gathers what matters now: the project's and chat's instructions, lessons, the issues involved with their full memory, a line for every other open issue, wake-ups already set, and new files.
3. The AI looks things up and acts through tools, or stays quiet. A run stops after 14 steps.
4. It ends with a private note saying what it did and why. The run is saved for the [inspector](../product/inspector.md).

## What code guarantees

| Guarantee | How |
|---|---|
| Only registered chats of published projects are read or written | Checked where messages enter and leave |
| Whose word a change rests on | Taken from the stored message or reaction, never from the AI |
| Every action names a rule, lesson or playbook | A made-up one is refused. "judgement" is allowed and shows in the record |
| Nobody can fake a message, a name or a team member | Typed text is flattened to one line, and names are cleaned |
| A wake-up that is no longer needed costs nothing | Checked before the AI is called |
| How often it has asked | Counted from the log |
| Internal IDs don't reach people | Such messages are refused |
| At most 5 messages in one run | Further ones are refused |

## When the AI is unavailable

It moves to the next account and carries on from the same step. If none work, it tells the project's alert chat once, stays silent elsewhere, tries again after 1, 5, 15 and then every 30 minutes, and says when it has caught up. No messages are lost.

## Trying it

- `./support chat` lets you talk to it in the terminal as Ada, the group lead or others, skip time, and ask why it did something.
- `./support test` checks the code with a pretend AI.
- `./support try` plays the [camp's examples](../../templates/camp/interfaces/support-group/examples.md) with a real AI, skipping the waiting. `./support try 4 5 --details` plays only those and shows each step. `--model provider/model` compares models.
- Accounts are [connected](../providers/connecting.md) with `./support login`.
