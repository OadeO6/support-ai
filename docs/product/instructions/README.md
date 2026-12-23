# Instructions

**Agreed 2026-12-23:** what the admin tells the bot is written as **two plain texts**, not as a form. The project has both, and so does each interface.

| | Instruction set | Rule set |
|---|---|---|
| **What it is** | A complete text: what this is, who is here, what we want to happen from start to finish, how to handle what comes up, how to sound, background | The few things that must always or never happen |
| **Followed** | With judgement, as a good new colleague would after reading it | Always |
| **Form** | Whatever headings and paragraphs the writer likes | Each rule is a sentence or short paragraph. Code gives it a number, such as R4, which is never given to another rule. What is indented under a rule, or listed after "Never:", belongs to it |
| **Length** | Usually 300 to 1,500 words | Short. Fewer rules are followed better |

There are no fields, types of rule or required sections.

| File | Covers |
|---|---|
| [example.md](example.md) | What the two texts look like |
| [writing-with-the-bot.md](writing-with-the-bot.md) | How the bot helps the admin write them |
| [how-it-is-applied.md](how-it-is-applied.md) | What the bot sees, which words win, and how we know they were followed |

**Why text:** it was the owner's request from the start, and [research](../../research/instruction-sets.md) found that the format makes little difference to how well a model follows instructions, while the number of rules makes a large one. ([ADR 0009](../../adr/0009-instructions-are-plain-text.md))

## What goes where

| Something like | Goes in |
|---|---|
| "Give the team about a minute, then tag Sam" | The instruction set. Lengths of time are simply written |
| "Never say a payment is confirmed" | The rule set |
| How to handle one kind of issue | The instruction set, if the admin wants it said. What the bot works out by itself is a [skill](../playbooks.md) |
| A list to look things up in, such as prices or offices | A document attached to the instruction set |
| Time zone, quiet hours, and where the bot tells the team what it learned | [Settings](../setting-up.md#settings), because code itself obeys them |

Nothing learned by the bot is ever mixed into these texts.

## As files

```
instructions.md   rules.md   reference/<name>.md
interfaces/<name>/
  instructions.md   rules.md
```

They take effect when saved, and older versions are kept. They can be exported as this folder and used as a template.
