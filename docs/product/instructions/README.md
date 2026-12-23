# Instruction sets

An instruction set is everything a project's creator gives the bot so that it behaves in a predictable, wanted way. It is made of several kinds of document, because each does a different job.

| File | Covers |
|---|---|
| [writing-rules.md](writing-rules.md) | How to write a rule the bot will follow |
| [writing-with-the-bot.md](writing-with-the-bot.md) | How the bot helps the admin write them |
| [how-it-is-applied.md](how-it-is-applied.md) | What the bot sees, which instruction wins, and how we know it was followed |

**Agreed:** the bot is guided by a full instruction set and not only by a brief. This standard is **proposed**, from [research](../../research/instruction-sets.md), and is tried first on [our camp](../../first-version/camp/README.md).

## The parts

| Part | Answers | Example |
|---|---|---|
| **Brief** | What is this, who is here, what are we trying to do? | "People bring ticket problems here. Tunde assigns work." |
| **Rules** | What should happen in this situation? | "When a new issue has nobody after a minute, ask the group lead." |
| **Guardrails** | What must never happen? | "Never say a payment is confirmed." |
| **Playbooks** | How is this kind of issue handled from start to finish? | Missing camp ID: what to ask, who approves, when it is done |
| **Reference** | What facts might be needed? | List of area councils and their leaders |
| **Timings** | How long, how often, when not to? | Wait 1 minute before asking who will handle it |
| **Tools and connections** | What may it use here? | Issue board, yes. Payment lookup, not yet |
| **Examples** | What does good look like? | Short conversations with the expected result |
| **Learned** | What has it learned? | Its own playbooks and [memory](../../architecture/memory.md), kept apart from what people wrote |

A **project** has its own set. Each **interface** has its own too, for what is special about that group or chat.

## As folders

```
project/
  brief.md   rules.md   guardrails.md   timings.md
  playbooks/<kind-of-issue>/
  reference/
  interfaces/<name>/
    brief.md   rules.md   timings.md   examples.md
```

They are edited on the dashboard, take effect when saved, and keep older versions. They can be exported as this folder and used as a template.
