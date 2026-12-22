# How Hermes learns

Checked 2026-12-22 by reading the docs and source of Hermes Agent, commit `9d3cb1c`. Nothing was run.

## The method

1. **Two kinds of knowledge.** Memory holds short facts and is always loaded. Skills hold how to do a kind of task and load when needed.
2. **A review after the work.** In the background, a copy of the agent rereads the conversation and decides what to save. By default this follows about every 10 user messages for memory, or 10 tool steps for skills.
3. **Corrections come first.** "Stop doing X" or a corrected step counts as a main reason to update the skill that governs that task.
4. **Fix, don't pile up.** It prefers changing the skill that was in use, then a related one, and only then creates a new one.
5. **Recall.** It can search past conversations when needed.
6. **Clean-up.** A "curator" runs about weekly when idle. Skills unused for 14 days are marked stale and archived after 30, never deleted.
7. **History and undo.** Each skill change is recorded and can be reversed.
8. **Optional approval.** By default it saves freely. A setting holds every change for approval.

## Rules in its review instructions worth copying

- Save only what the conversation supports. Don't guess about people.
- **Never turn a one-off request into a standing one**, unless the person says "always", "from now on" or similar.
- Write the general rule and why, not the story of what happened.
- The same lesson learned twice is one rule.
- Correct the sentence that was wrong. Don't add "update: actually..." below it.
- Don't save temporary failures, or "this doesn't work", as lasting rules.
- Don't save steps that never led to a fix.
- Keep memory small, with a size limit.

## The whole process, step by step

Traced in the code on 2026-12-22, commit `9d3cb1c`. Still not run.

1. **Before working**, the agent must look through its list of skills and open any that might fit, even partly.
2. **While working**, it fixes a skill at once if it finds a step missing or wrong. This is separate from the review.
3. **After its reply is sent**, a review may start: about every 10 user messages for memory, or 10 tool steps for skills. A new message from the person interrupts it.
4. **The review** is a copy of the agent with the same conversation. It can read, and change only skills and memory. It can't send messages or act. A comment in the code puts it at about 30,000 tokens each time.
5. **It decides where a thing belongs.** Memory is only for facts that matter every time. Anything about doing a kind of task, including the person's corrections, goes into that task's skill. Each fact is kept in one place.
6. **It saves in this order:** fix the skill that was in use, extend a related one, add a reference page, and only then create a new skill.
7. **Limits stop it going wrong.** It must reread a skill before changing it. Memory has a fixed size, and a full one refuses new entries until something is shortened or removed. A review that nobody asked for may add to memory but not delete from it.
8. **It tells the person** in one line what it saved.
9. **Every skill change is recorded** with copies from before and after, and one change can be reversed. A person can lock a skill so the agent can't touch it.
10. **Clean-up** runs weekly when idle, by age. Merging overlapping skills with AI is off by default.

There are also two commands: `/learn` turns a document, a folder or "what we just did" into a skill, and `/refine` starts a review now.

It counts how often a skill is used, and whether it is used again after a fix. We found nothing that checks whether the skill led to a good result.

## What doesn't carry over

- **Hermes learns from its own work.** Our bot doesn't fix issues, our team does. So it must also learn by watching what the team asks, decides and does.
- **It has one shared memory** for everyone allowed to talk to it. We found no rule that some people in a group may teach it and others may not.
- **Its reviews count messages.** A busy group would trigger them constantly, for ordinary chat.

## Where it keeps memory

| Layer | What it uses |
|---|---|
| **Normal memory** | Two small text files, `MEMORY.md` and `USER.md`, about 1,300 tokens together and always loaded |
| **Past conversations** | A SQLite database with full-text search (FTS5), searched only when needed |
| **How to do things** | Skill files |
| **Shared memory** | Nothing built in. Memory belongs to one agent, and its docs point to an outside memory service for sharing, such as Honcho, Mem0 or Hindsight. One can be active at a time |

Pi has none of this. It can save conversations and load instruction files, but we found no memory layer in it.

We don't need an outside service. One bot serves every interface in a project, so all of them already use the same project documents and SQLite database.

## How it runs sessions

| | Hermes by default | Us |
|---|---|---|
| **Different chats** | Run at the same time | Same |
| **Inside a group** | A separate session for each person. One shared session is a setting | One shared session, because the bot must follow the lead, the submitter and the assignee together |
| **Length** | One continuing session per chat, shortened when it gets long | Same |
| **New message while busy** | Interrupts the current work. Waiting or adding it to the current work are settings | Waits, then is handled with any others |
| **Limit on sessions at once** | None, but can be set | Same |

Hermes's defaults suit a personal assistant talking to one person. Ours suit a helper in a busy group.

## What we change

| Hermes | Us | Why |
|---|---|---|
| Mostly serves one person who is trusted | Many people, and only the team can teach | Submitters can write to the bot |
| Saves everything freely, or holds everything for approval | Depends on risk | Saves the team effort but protects permissions |
| Rules are written guidance | Permissions and guardrails are enforced by code | Guidance can be forgotten or talked around |
| Reviews after a number of messages | Reviews when an issue is resolved or a correction is made | Our work comes in issues |
| Memory belongs to one agent | Memory belongs to a project | Projects are isolated |

The result is in [learning](../product/learning.md).

## Sources

- [Sessions](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/sessions.mdx)
- [Memory providers](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/memory-providers.md)
- [Memory docs](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/memory.md)
- [Skills docs](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/skills.md)
- [Curator docs](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/curator.md)
- [Review instructions](https://github.com/NousResearch/hermes-agent/blob/main/agent/background_review.py)
