# Working out instructions with the bot

**Agreed 2026-12-23:** the bot helps the admin write both texts. It finds out what they want through a conversation, then writes a draft they can accept or change.

It is the first general [skill](../../architecture/agent.md#skills-how-it-knows-what-to-do): every project has it.

## How it behaves

**Agreed:** it is a skilled helper that thinks, not a form. It has a goal, not a list of questions.

- **Its goal** is instructions that make the bot act as the admin would, even in situations nobody mentioned.
- It works out what it still doesn't know that would change what it does, and asks that. Each answer decides the next question.
- It looks up what it can: the present texts, people, issues, what it learned and past messages. It asks only for decisions and for what only the admin knows.
- It digs. Vague words get a real case, contradictions are pointed out, and it says so when it thinks something will go wrong.
- It gives its own suggestion with each question, so "yes" is often enough.
- It tries hard cases on the admin: two wishes that collide, someone who is away, a person who won't stop asking.
- It asks less when the admin is in a hurry, and marks what it assumed.

## One draft

A project has one draft. It can change the instruction set, the rule set or both, for the project and any interface, so parts that touch each other are seen together.

1. **Drafted.** The bot writes and changes it as the conversation goes on. It is kept, so the admin can stop and carry on another day, in another interface.
2. **Shown exactly.** Code shows the changes in place, removed and added words, and what was assumed. It is never the bot's summary.
3. **Decided.** Accept, edit, leave out one change, or discard. Only accepting puts it into effect. Older versions are kept.

What code makes sure of:

- The admin accepts exactly what they were shown. If anything changed since, it is shown again.
- If the admin also edits a text by hand, the draft is fitted onto the new text, paragraph by paragraph. Where both changed the same paragraph, theirs stays, and the draft shows both until that is settled.
- Only a message after the draft was shown counts as a yes, or a reaction to the message that showed it. If the draft changed while it was being sent, it has to be shown again.
- What they took out of a draft is remembered after the rest is accepted, so it isn't proposed again.
- The bot never changes what the admin wrote by itself.

## Small corrections

"You tag Sam too much" doesn't need an interview. The bot finds the words behind it. If they are the cause, it drafts the smallest change. If not, it [learns](../learning.md#whose-fault-was-it) instead.

## Where

In the interfaces only the admin uses: [web and terminal](../interfaces.md#web-and-terminal), and the admin's own private chat once it is added. Not in groups or other people's chats.

There is no separate page for this. It is an ordinary conversation with the bot.
