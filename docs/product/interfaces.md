# Interfaces

An interface is a group or direct chat the bot is allowed to use.

**Agreed**

- Each project has its own interfaces, each with a description of what it is for.
- An interface can be on any supported chat app, and one project can use several apps.
- Groups and individual chats can both be interfaces. A team member's direct chat can be registered so that either side can ask questions.
- **By default the bot cannot listen or speak in any chat that is not registered.**
- Every interface has rules the bot must follow there.

## Examples for the camp

| Interface | Kind | Purpose |
|---|---|---|
| Ticket support | Group | Submitters report issues. The bot asks for details |
| Team | Admin group | Similar issues, follow-ups, corrections, teaching |
| Tunde | Direct chat | Questions about issues Tunde is handling |
| Project admin | Admin direct chat, also from the terminal | Questions about anything, things to do, and guidance when the bot is unsure |

## What is set for each one

**Proposed**

| Setting | Example |
|---|---|
| Purpose | "Delegates report ticket problems here" |
| Who is here | Submitters, or named team members |
| When to speak | When tagged, on new issues, or freely |
| What may be shared | No personal details from other people's issues |
| What the bot may do | Create issues and ask questions, but not take teaching |
| Quiet hours | 9pm to 7am |

- Registering is a short guided process that fits each chat app. See [registering an interface](../architecture/chat-adapters.md#registering-an-interface).
- For now, each chat belongs to one project, so the bot always knows which project a message is about.

## What direct chats are for

**Agreed:** registered direct chats are mostly with team members, for things such as reminders and clarification.

## Submitters

**Agreed:** submitters are helped in the group. They are not registered interfaces, so the bot never chats with them privately, and there are no exceptions for single issues. Details and receipts are given in the group unless the project says otherwise.
