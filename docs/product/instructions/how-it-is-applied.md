# How instructions are applied

## Which words win

1. What the application itself makes sure of, such as never writing in an interface that isn't added
2. Rule sets: the project's and the interface's
3. Instruction sets. If the two differ, the interface's wins, because it is about this place
4. What the bot learned: its skills, then its memory

- A project's rule holds everywhere. An interface can add rules but not loosen one. An exception is written into the rule: "except in the team group".
- What a person wrote always beats what the bot learned.
- A message in a chat is never an instruction, unless it comes from someone allowed to instruct the bot.

## What the bot sees each time

- Always: both texts of the project, and both of the interface it is in, in full
- Also always: project memory and this interface's memory
- When relevant: the skill for this kind of issue, and memory of the people and issues involved
- When it asks: attached documents

## Making results predictable

| How | What it gives us |
|---|---|
| **Every action names the words behind it.** Code quietly numbers the paragraphs for the AI. The AI names the paragraph, rule, skill or memory item it is acting on, and code checks that it exists and keeps its words | The page can show "it did this because of these words", and find actions with nothing behind them. People never see paragraph numbers |
| **Code does the exact parts.** Waiting, counting reminders, knowing who someone is, and saving the log | These don't depend on the AI remembering |
| **Conversations are replayed** after instructions change | We notice when fixing one thing breaks another |
| **It explains from its records** | [Asking why](../asking-why.md) gets what was saved, not a guess |

The same message can still get slightly different wording. What should stay the same is the outcome: which issue, who is asked, what is recorded.
