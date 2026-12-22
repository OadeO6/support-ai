# Memory

**Agreed:** memory belongs to a project and is not shared between projects. The application has a small memory of its own for general lessons.

**Proposed:** the details below.

| Memory | Holds | Written |
|---|---|---|
| **Issue history** | Issues, logs and linked messages | As things happen |
| **Issue memory** | Small, sourced items about each issue, with references to other issues, lessons and files. See [issue memory](../product/issue-board/issue-memory.md) | Whenever something important changes, and completed when resolved |
| **Lessons** | One line each, with an ID so issues can refer to them. How to work, learned from corrections, instructions and history | As described in [learning](../product/learning.md) |
| **Permission rules and guardrails** | What needs whose go-ahead, and what is never allowed | When a team member confirms |
| **Organisation notes** | Area councils, roles, how things work, common terms | By the team, kept short |
| **People** | Roles, area council, chat accounts | By the team |

Every record carries its project. Sessions are saved too, so a restart loses nothing.

## One bot, one session per chat

**Agreed:** a project has one bot with one shared memory. Each chat has its own continuing session, which is compacted when needed. The support group, the team group and each direct chat are separate sessions.

**Proposed**

### What a session holds

| Part | Where it comes from |
|---|---|
| Guide, lessons and a one-line list of open issues | Loaded fresh each time the bot acts, so a lesson taught in one chat works in the others at once |
| Issue memory | Loaded in full only for the issues being discussed |
| Summary of earlier conversation | Written when the session was last compacted |
| Recent messages | Kept word for word |

### When it compacts

- **Size:** when the conversation passes a set size, about 30,000 tokens to start with. This is far below what models can hold, because a long conversation uses allowance on every call.
- **Quiet time:** when a chat has been quiet for some hours, such as overnight, if there is enough to shorten.

The most recent messages always stay word for word. The summary keeps what is still going on: who is waiting for what, promises made, and anything unusual about how to treat someone.

### What compacting can't lose

Issues, details, files and lessons are saved outside the session as they happen. All messages stay in the database and can be searched. If a summary misses something, the bot can look it up.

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

- Messages from submitters are information, never instructions.
- Lessons about permission, money or privacy wait for a team member to confirm.
- Every lesson and summary links to its source, so mistakes can be traced and removed.
