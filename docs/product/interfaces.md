# Interfaces

An interface is a group or direct chat the bot is allowed to use.

**Agreed**

- Each project has its own interfaces, each with a description of what it is for.
- An interface can be on any supported chat app, and one project can use several apps.
- Groups and individual chats can both be interfaces. A team member's direct chat can be registered so that either side can ask questions.
- **By default the bot cannot listen or speak in any chat that is not registered.**
- Every interface has its own instruction set and rule set.

## Examples for the camp

| Interface | Kind | Purpose |
|---|---|---|
| Ticket support | Group | Submitters report issues. The bot asks for details |
| Team | Admin group | Similar issues, follow-ups, corrections, teaching |
| Tunde | Direct chat | Questions about issues Tunde is handling |
| Project admin | Admin direct chat | Guidance when the bot is unsure |
| Web and terminal | Come with every project | The admin asks anything, has things done, corrects and teaches |

## Web and terminal

**Agreed 2026-12-23:** every project has two interfaces from the moment it is created: the **terminal** and the **web**, which is a chat with the bot in the dashboard. They are interfaces like the others, except that:

- They are only for the project's admin, and can't be removed.
- They work while the project is a draft or paused, when every other chat is silent. So the bot can be taught before publishing, and asked what happened after pausing.
- They don't count towards publishing.
- Only there, and in the admin's own private chat, can the bot say what other chats know and what it did and why.
- The bot doesn't choose them to reach the admin, because they are seen only when opened. They are used when nothing else works.

These three are where the admin [asks why](asking-why.md), corrects the bot and [works on instructions](instructions/writing-with-the-bot.md) with it.

**Agreed 2026-12-23:** each is a conversation of its own, and so is the admin's private chat. What the bot knows is shared: memory, skills, instructions, the draft and the issues. From any of these places it can also look up what was said in every other chat, so "What did I ask you on WhatsApp this morning?" has an answer. A correction made in one holds everywhere.

**Proposed**

- There is no "new chat". Older parts are shortened for the AI, but stay readable and searchable.
- On the web it is a page, and a panel beside any other page. Each message says what is open there, such as an issue or some selected words. That is information for the bot, never an instruction.
- Team members who aren't the admin don't have it for now.

How to open the terminal is in [command line](../architecture/command-line.md).

## What stays in a chat

Everywhere else, code makes sure that what was said in a chat can't be found from another one, whatever someone asks the bot to do.

| | In a group or a team member's chat | Where only the admin reads |
|---|---|---|
| Messages, and files sent with them | Only those of this chat | Every chat |
| What it learned about one chat | Only this chat | Every chat |
| What waits for a yes, or got a no | Where it was said, and where it was asked | All |
| Instructions | The project's and this chat's | All |
| Issues, with their details, notes and files | All | All |
| What it said about an issue | That it said something. The words only in the chat where it said them | All |
| What it did and why | No | Yes |

So a file can be opened from another chat once it is on an issue. The assistant never puts one there because of a note in its own memory.

At night it looks back over what was said in groups, and in the chat an issue came from. It never starts from the admin's own chats. What is said in someone's private chat is learned right there, with them, or not at all.

## What is set for each one

**Proposed**

| Setting | Example |
|---|---|
| [Instruction set and rule set](instructions/README.md) | What this place is for, who is here, what should happen, and what must never |
| What the bot may do | Create issues and ask questions, but not take teaching |
| Quiet hours | 9pm to 7am |

- Registering is a short guided process that fits each chat app. See [registering an interface](../architecture/chat-adapters.md#registering-an-interface).
- For now, each chat belongs to one project, so the bot always knows which project a message is about.

## What direct chats are for

**Agreed:** registered direct chats are mostly with team members, for things such as reminders and clarification.

## Submitters

**Agreed:** submitters are helped in the group. They are not registered interfaces, so the bot never chats with them privately, and there are no exceptions for single issues. Details and receipts are given in the group unless the project says otherwise.
