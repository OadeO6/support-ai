# Memory

**Agreed**

- The project, each interface, each person and each issue has its own memory.
- The AI writes and looks after these itself. They are made for the AI, not for people to read, so they are kept compact and hold only what matters.
- Memory belongs to a project and is not shared between projects.

The details below are **proposed**.

## The levels

| Memory | Holds | Example | Shown to the AI |
|---|---|---|---|
| **Project** | How this organisation works, terms, people's roles, notices | "Councils confirm payments, not us" | Always |
| **Interface** | What is particular to one chat, and the people met there | "People here often write in the evening" | In that chat only |
| **Person** | Someone registered in the project | "Tunde: camp IDs. Prefers all details in one message" | Wherever they take part |
| **Issue** | Everything needed to continue one issue. See [issue memory](../product/issue-board/issue-memory.md) | "Waiting for the payment reference" | Whenever the issue comes up |

Beside these are:

- **Playbooks:** how to handle each kind of issue. See [playbooks](../product/playbooks.md). A list is always shown, and one is opened when needed.
- **Instructions:** what people wrote. The AI never changes them.
- **Records:** every message, issue, log and file. Never loaded, but searchable, so nothing is lost by keeping memory small.

What used to be called lessons become items in project or interface memory, or steps in a playbook. That leaves fewer places to look.

## People

**Agreed**

- **Registered in the project:** the bot recognises them by number in every chat, and remembers them across the whole project.
- **Not registered:** the bot remembers them a little, only in the group where it met them.

**Proposed**

- Their issues are still found by number anywhere in the project, so an issue isn't opened twice because they wrote in another group.
- If they are registered later, what is known about them moves to their own memory.
- Only what was clearly said or seen, and useful for helping them: their council, what they asked before, how they like to be addressed. No opinions about them.
- What is known about unregistered people fades if they aren't seen for a while.

## One format everywhere

All levels use the format of [issue memory](../product/issue-board/issue-memory.md): short items, each with an ID, a kind, a source, and marks for "only a claim" and "team only". The AI adds, replaces or closes single items, and code checks each change.

```
project
k4 fact: councils confirm payments, not us [lead m210]
k9 notice until 2026-12-23: registration portal down, don't open issues for it [admin m402]

interface support-group
k2 habit: greetings and prayers each morning, no reply needed [seen]
c17 Ada: Ikeja. Issues #42, #47

person p3 Tunde
k1 handles: camp IDs, name corrections [seen 6 times]
k2 likes: all details in one message [m318]
```

## Keeping it small

| Memory | Limit to start with, in tokens |
|---|---|
| Project | 800 |
| Interface | 500 |
| Person | 100 |
| Issue | 400 |
| Playbook | 1,500 |

- When one is full, the AI must shorten or remove something before adding more, as in Hermes.
- Notices end by themselves on their date.
- A nightly tidy merges repeats and archives what hasn't been useful. Nothing is deleted for good.

## Who may hear it

- Interface memory stays in its chat. Something learned in the team group reaches the support group only if it belongs in project memory or a playbook.
- "Team only" items can guide the bot anywhere, but it doesn't repeat them to anyone outside the team.

## One bot, one session per chat

**Agreed:** a project has one bot with one shared memory. Each chat has its own continuing session, which is compacted when needed. The support group, the team group and each direct chat are separate sessions.

**Proposed**

### What a session holds

| Part | Where it comes from |
|---|---|
| Instructions, project memory, this interface's memory and a one-line list of open issues | Loaded fresh each time the bot acts, so what it learns in one chat works in the others at once |
| Memory of the people taking part, and of the issues being discussed | Loaded only when they come up |
| Summary of earlier conversation | Written when the session was last compacted |
| Recent messages | Kept word for word |

### When it compacts

- **Size:** when the conversation passes a set size, about 30,000 tokens to start with. This is far below what models can hold, because a long conversation uses allowance on every call.
- **Quiet time:** when a chat has been quiet for some hours, such as overnight, if there is enough to shorten.

The most recent messages always stay word for word. The summary keeps what is still going on: who is waiting for what, promises made, and anything unusual about how to treat someone.

### What compacting can't lose

Issues, details, files and what was learned are saved outside the session as they happen. All messages stay in the database and can be searched. If a summary misses something, the bot can look it up.

### Sessions at once

- **Different chats run at the same time**, so a busy support group doesn't hold up the team group.
- **Each chat handles one thing at a time.** Two at once in the same chat could answer twice or open the same issue twice.
- **Messages that arrive meanwhile are handled together** next, so ten quick messages don't need ten turns.
- **No fixed limit** on how many chats run at once. It is a setting, in case an AI account starts refusing requests. Live messages go before background jobs.
- **If two sessions change the same issue**, the board makes the later one read the new version and decide again. See [preventing mistakes](issue-board.md#preventing-mistakes).

### What Pi provides

`pi-agent-core` has a place to plug compaction in (`transformContext`), and `pi-ai` can estimate a conversation's size. The finished compaction code is in Pi's coding assistant, so we write a small version of our own.

## Finding similar issues

1. The agent describes the problem in a few search terms, including other ways people say it.
2. Text search over issue memories, open and resolved, returns the closest few.
3. The agent reads those and decides whether any is a real match.

If this misses too many, add search by meaning (embeddings). OpenCode Go offers embedding models that any script may call. Start simple and [measure first](../todo/to-test.md).

## Trust

Who may teach the bot, and what needs confirming, is in [learning](../product/learning.md).
