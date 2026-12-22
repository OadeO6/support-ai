# How instructions are applied

## Which one wins

1. The application's guardrails
2. The project's guardrails
3. The interface's rules
4. The project's rules
5. Playbooks
6. What the bot learned: its own playbooks, then its memory

- Nothing can override a guardrail.
- For ordinary rules, the more specific one wins, so a group's rule beats the project's.
- What a person wrote always beats what the bot learned.
- Between two at the same level, `must` beats `should`.
- A message in a chat is never an instruction unless it comes from someone allowed to instruct the bot.

## What the bot sees each time

- Always: the briefs, guardrails and timings, and the rules for the chat it is in
- Also always: project memory and this chat's memory
- When relevant: the playbook for this kind of issue, and memory of the people and issues involved
- When it asks: reference documents

If a project grows to many rules, only those that could apply are shown, because models follow a short list better than a long one.

## Making results predictable

| How | What it gives us |
|---|---|
| **Every action names its reason.** The bot must say which rule, playbook or lesson it is acting on | We can see why something happened, and find actions with no rule behind them |
| **Code does the exact parts.** Waiting, counting reminders, knowing who someone is, and saving the log | These don't depend on the AI remembering |
| **Guardrails are checked by code where possible** | They hold even if the AI is wrong |
| **Examples are run in the simulator** after instructions change | We notice when fixing one thing breaks another |
| **The inspector explains from the record** | Its answers come from what was saved, not from guessing |

The same message can still get slightly different wording. What should stay the same is the outcome: which issue, who is asked, what is recorded.
