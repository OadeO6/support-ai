# Learning

**Agreed:** the bot gets better over time, mainly within each project, so the team doesn't repeat itself. Hermes learns from its own work. Here the team does the fixing, so our bot also learns by **watching the team and asking**. Corrections matter most.

We follow Hermes's method where it fits. See [how Hermes learns](../research/hermes-learning.md).

**Built and tested** on 2026-12-22, except learning from documents and past chats, and general skills shared between projects. How it works inside is in [engine](../architecture/engine.md#learning-as-built).

## Where it learns from

| Source | Example |
|---|---|
| **Being corrected** | "No, #042 isn't a duplicate, the councils are different" |
| **Being told** | "From now on, ask for the registration email" |
| **Asking** | It asks the lead in a private chat why #031 needed approval, and learns from the answer |
| **Watching the team** | Tunde asks for the same detail every time. The lead gives payment problems to Bola |
| **Results** | What fixed the issue, how long it took, whether it was reopened |
| **Its own work** | It asked for two things in separate messages and lost a day. Next time it asks once |
| **Documents and past chats** | The admin gives it an exported chat or a guide to learn from |

It never learns rules from submitters. What they write is only evidence about their own case.

## Where each thing goes

| What it learned | Where it is kept |
|---|---|
| How to handle a kind of issue | That [playbook](playbooks.md) |
| A fact or habit true across the project | Project memory |
| Something true only in one chat | That interface's memory |
| Something about a person | That person's memory |
| Something about one issue | That issue's memory |
| True only for now, such as "the portal is down today" | A notice with an end date, in project or interface memory |
| Useful to any team, with no project details | Suggested as a general skill. The application's owner must accept it |
| The admin's instructions caused the mistake | Nowhere. The admin is told which instruction, and decides |

Each thing is kept in one place only. The levels are described in [memory](../architecture/memory.md).

## Whose fault was it?

**Agreed 2026-12-23:** a correction normally improves the bot's own memory or skills. If the instruction set or a rule is the cause, it says so, and the admin decides. It judges from the record of what it did and the words it named as the reason.

| What the record shows | What happens |
|---|---|
| The written words told it to | It learns nothing, because written words beat memory and it would happen again. It quotes them, and they [work out a change](instructions/writing-with-the-bot.md) together |
| The words were right and it didn't follow them | Its own mistake. It says so and notes it. If it happens again with the same words, it tells the admin they may be unclear, and suggests better ones |
| Nothing written covers it | It learns, and says so in one line: "Noted. From now on..." |
| Something it had learned was wrong | It corrects that, and says what it was and is now |
| Two written things disagree | It shows both and asks |
| It couldn't, because an interface, connection or tool is missing | It says what is missing |

- Code helps: when the action being corrected rested on written words, saving a lesson answers with those words, and says that learning won't change it.
- If a team member corrects it in a group and the written words are the cause, it tells the admin in their own private chat, or in their terminal if they have none, and doesn't argue in the group. It never does that in a group, because it quotes what they wrote.

## When it learns

1. **During the work.** A clear correction or instruction is saved at once.
2. **After an answer** to something it asked.
3. **When an issue is resolved or reopened.** It looks back over the whole case.
4. **Once a night, if there was anything new.** It looks for patterns across cases, and tidies up.

In 3 and 4, a separate run looks back. It can only change memory and playbooks, and can't write in a chat. It gives way to live messages, and waits if no AI account is available.

## How it decides

- Fix what is there before adding something new.
- Save the general rule and why, not the story.
- Save only what was said or clearly seen. If it is a guess, ask.
- **Agreed:** a yes for one case is not a rule, unless the person says "always" or similar.
- **Agreed:** one clear example is enough to start using something.
- Don't save passing failures as facts.

## Asking for clarification

**Agreed:** the bot asks when something isn't obvious, or when it is safer to check. There is no fixed limit. It should be wise enough to know when to ask, as a sensible new team member would.

**Proposed:** what helps it judge

- Ask when a wrong guess could cause trouble, or when the answer would change what it does.
- Don't ask what its instructions, memory or past cases already answer. Look there first.
- Ask the person most likely to know, in a registered private chat or the team group.
- Learn from the answer, so it doesn't need to ask again.

## Telling the team, and confirming

- It says in the team group what it learned, in one line, so anyone can say no.
- **Needs the admin's yes first:** anything about permissions, money, privacy or who decides. The project's instructions can let others decide too, such as the group lead.
- Anyone on the team can ask "what do you know about camp IDs?" or say "forget that".

## Knowing whether it worked

Every action already names the playbook step or memory item behind it. So we can see which ones were followed by a correction, a reopened issue or a quick fix. Steps that work become trusted. Steps that keep being corrected are fixed or dropped. We found nothing like this in Hermes.

## Staying safe

- The newest word wins. Something the team dropped can't come back from an older message.
- What a person wrote always beats what the bot learned. See [which one wins](instructions/how-it-is-applied.md#which-words-win).
- Every change keeps its source and the version before it, and can be undone.
- Unused things are archived, not deleted.
