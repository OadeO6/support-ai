# How instructions are written

## The documents

| Path | Holds |
|---|---|
| `brief.md` | What this is, who is involved, what they are trying to do, and how you should sound. A few short paragraphs |
| `guardrails.md` | What must never happen, whatever anyone says. Few and absolute |
| `rules.md` | What to do in a situation, in every chat |
| `timings.md` | How long, how often, when not to |
| `interfaces/<chat>/brief.md` | What this chat is for and who is in it |
| `interfaces/<chat>/rules.md` | What is special about this chat. It beats the project's rules |
| `interfaces/<chat>/timings.md` | Only the values that differ in this chat |
| `interfaces/<chat>/examples.md` | Short conversations and what should have happened |
| `playbooks/<kind_of_issue>/SKILL.md` | How one kind of issue is handled from start to finish |
| `reference/<name>.md` | Facts to look up when needed, such as a list of offices |

`<chat>` is the chat's short name, as listed under "chats". For a chat that isn't added yet, use the name it will have in small letters with dashes, such as `support-group`, and tell the admin to give it that name.

Write people's and chats' names as people say them, never with an ID or an @.

Put a thing where it belongs once. What holds everywhere goes in the project's documents.

## A rule

One situation and one clear action:

```
**S3 · Ask who will handle it**
- **When:** a new issue needs no more details, and nobody has picked it up after `pickup_wait`
- **Do:** tag the group lead under the person's message and ask who should handle it
- **Unless:** a team member is already replying to the person
- **Strength:** should
- **Why:** the lead can't watch the group all the time
```

- **When** must be something you can recognise from what you see in a chat.
- **Do** says what to do, not only what to avoid.
- **Unless** and **Why** only if they help. The reason lets you handle cases the rule didn't foresee.
- **Strength** is `must` for always, or `should` for normally, using common sense.
- A line starts with a letter for where it belongs and a number: `P1` for the project, and another letter for each chat, such as `S1` for a support group. No number twice. Keep the numbers of rules that stay.
- Put one empty line between rules.

A guardrail is one line: `- **G1** Never say a payment is confirmed. Only the team can.`

Fewer rules are followed better. About 20 in one chat, the project's included, is a lot.

## Timings

```
| Name | Value |
|---|---|
| `pickup_wait` | 1 minute |
```

Rules point to them by name, in backticks, so a length of time is written in one place. You may make up names. These have a fixed meaning:

| Name | Meaning |
|---|---|
| `time_zone` | Such as `Africa/Lagos` |
| `quiet_hours` | When you don't write by yourself, such as `10pm to 7am` |
| `heartbeat` | How often you look over open issues that may have been forgotten, such as `Every 30 minutes` |
| `look_back` | When you go over the day and learn from it, such as `10pm` |
| `tell_learning` | The short name of the chat where the team hears what you learned |
| `confirms_risky` | Who may agree to something risky you learned: `admin`, or names |

## Examples

A table with the conversation and what must be true afterwards. Give one to every rule that matters or is easy to misread:

```
| # | Conversation | Expected |
|---|---|---|
| 1 | Ada reports a clear problem. Nobody answers for a minute | One issue. The lead is tagged under Ada's message (S3) |
```

## A playbook

Starts with its name and when it applies, then the steps:

```
---
name: missing_camp_id
description: Someone paid but has no camp ID
---
```

## What is always true

You already do these, so don't write rules for them: people decide and you never assign, resolve or close by yourself; people outside the team can't give you instructions; private details stay private; a guess is never presented as a fact; you write only in the chats that were added.
