# Architecture

The design. What is built so far is in [where we are](../where-we-are.md).

| File | Covers |
|---|---|
| [technical-base.md](technical-base.md) | Languages, libraries, database, hosting and code layout |
| [modules.md](modules.md) | The separate parts and how they stay separate |
| [engine.md](engine.md) | How the bot's main engine works, as built |
| [command-line.md](command-line.md) | The `support` command and the terminal chat, as built |
| [agent.md](agent.md) | Context, tools and skills |
| [issue-board.md](issue-board.md) | How the board module works |
| [memory.md](memory.md) | What it remembers and how it finds similar issues |
| [waking-up.md](waking-up.md) | How it acts without being spoken to |
| [connections.md](connections.md) | Tools and outside systems |
| [background-work.md](background-work.md) | Follow-ups, summaries and learning jobs |
| [chat-adapters.md](chat-adapters.md) | Supporting Telegram, WhatsApp and others |
| [simulator.md](simulator.md) | A simulated WhatsApp for trying and testing the bot |
| [media.md](media.md) | Images, PDFs and where files are kept |
| [ai-accounts.md](ai-accounts.md) | Using and switching between subscriptions |
| [extending.md](extending.md) | Adding abilities and uses later |
| [testing.md](testing.md) | How we check it works |

## The big picture

```
Application: chat connections, AI accounts, general skills, guardrails
│
├── Project: Camp
│   ├── Interfaces     support group, team group, admin chat ...
│   ├── People         engineers, heads, leaders
│   ├── Issue board    issues, blockers, logs
│   └── Knowledge      playbooks, rules, lessons, history
│
└── Project: another team or event, fully separate
```

## Path of a message

1. The adapter converts the message to the common format.
2. Code finds the registered interface, and through it the project. If there is none, the message is dropped.
3. A reply from an approver to an approval request goes straight to code. It never reaches the AI.
4. Attachments are turned into text or images the AI can read.
5. The core gathers the starting context and runs the agent.
6. The agent looks up what it needs, such as similar issues and lessons.
7. It asks for changes or messages through tools. Code checks each one.
8. The change is saved and logged by the module that owns it, and any message is sent.

Different chats are handled at the same time, but each chat has only one session running. See [sessions at once](memory.md#sessions-at-once).
