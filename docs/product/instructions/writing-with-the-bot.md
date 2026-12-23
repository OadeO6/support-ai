# Writing instructions with the bot

**Agreed 2026-12-23:** the bot helps the admin write their instructions. It finds out what they want through a conversation, then writes a draft they can accept or change.

It is the first general [skill](../../architecture/agent.md#skills-how-it-knows-what-to-do): every project has it.

## How it behaves

**Agreed:** it is a skilled helper that thinks, not a form. It has a goal, not a list of questions.

- **Its goal** is instructions that make the bot act as the admin would, even in situations nobody mentioned.
- It works out what it still doesn't know that would change what it does, and asks that. Each answer decides the next question.
- It looks up what it can: the present instructions, people, issues, what it learned and past messages. It asks only for decisions and for what only the admin knows.
- It digs. Vague words get a real case, contradictions are pointed out, and it says so when it thinks something will go wrong.
- It gives its own suggestion with each question, so "yes" is often enough.
- It tries hard cases on the admin: two rules that collide, someone who is away, a person who won't stop asking.
- It asks less when the admin is in a hurry, and marks what it assumed.

## From conversation to instructions

1. **Draft.** The bot writes and changes a draft as the conversation goes on. It is kept, so the admin can stop and carry on another day.
2. **Shown exactly.** Code shows the draft, not the bot's summary of it: what is new, what changes and from what, and what was assumed.
3. **Accepted.** The admin says yes, or uses `/draft` to accept, edit or throw it away. Only then does it take effect. Older versions are kept.

Code makes sure of this: only the admin's own message, written after they were shown exactly that draft, can put it into effect. If anything has changed since, it must be shown again. So the bot still never changes what the admin wrote by itself.

It also works for small changes. "You tag the lead too much" leads to the rule behind it, and to a draft that changes only that.

## One draft for each project

Work on several chats adds to the same draft, so rules that touch each other are seen together. It is the same draft in the terminal and on the dashboard: started in one, it can be finished in the other.

## Where

In the project's [terminal](../interfaces.md#the-terminal) first, then on the dashboard's Instructions page. Not in groups or other people's chats.
