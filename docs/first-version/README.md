# First version

The camp is already on, so this is only what we need now. Where it differs from the fuller [product](../product/README.md) design, this page wins.

| File | Covers |
|---|---|
| [camp/](camp/README.md) | Draft instruction set for our camp |

How it is built is in the [technical base](../architecture/technical-base.md).

## Goal

**Agreed:** the bot is in the group like a normal team member. It tracks issues and handles vague, repeated and duplicate messages, so the team can spend its attention on real problems.

## Included

- One project for this camp, with a support group, a team group and a few individual chats as interfaces
- Recording issues, and telling apart several issues from one person
- A log for each issue of everything the AI or a person does
- A compact AI memory for each issue, with references to related issues, lessons and files
- Asking the group lead who should pick an issue
- Asking for missing details, once it knows they are needed, and reminding people who haven't given them
- Pointing out duplicates in the team group
- Reminding the assignee when the submitter asks again
- A "needs approval" tag, based on history or rules
- Learning from what the team says and does
- Images and PDFs. Voice notes are saved to the issue
- A simple issue board: list, issue page, assign, change status, handle the approval tag

## What belongs where

| The application provides | The instruction set decides |
|---|---|
| Reading and sending messages, replies, tags, reactions and files | When to speak, and how |
| The issue board and its log | What counts as an issue, and what details it needs |
| Waiting and checking back | How long to wait, and for what |
| Knowing who someone is | Who does what in each group |
| Remembering and learning | What matters to this team |

## Settled on 22 December

- We test in a [WhatsApp simulator](../architecture/simulator.md) first, in a test project. When everything is ready, we create the real project, using the test project's briefs as a template.
- Interfaces are set up by the user. The only rule is that an active project has at least one.
- How the bot behaves in a group comes from that group's [instructions](../product/instructions/README.md). For the camp, it works mostly in the support group.
- The bot can [wake itself up](../architecture/waking-up.md): check back later, watch for something, run on a schedule, and look over open issues regularly. It can send and notice reactions.
- One example is enough for the bot to start asking for a detail itself. It says so in the team group.
- Any team member can resolve an issue or clear the approval tag.
- Past WhatsApp messages can be exported and loaded, with the open issues checked by the team first.
- If the AI is unavailable, the bot stays silent, sends a notification where the project says, and catches up later.
- It writes in normal English.
- The admin [sets up](../product/setting-up.md) projects, people, interfaces and instructions on the dashboard. Anyone with an account can create a project, and becomes its admin.
- The admin can ask the [inspector](../product/inspector.md) why the bot did something.
- Only the admin edits the instruction set, and changes apply when saved. What the bot learns is kept separately as lessons.
- Users sign in with an email and password.
- What someone may do depends on who they are, not which group they write in.

## Not yet

- Daily summaries
- Approval requests sent to heads and leaders
- Lessons found by background review of history
- Main issues for shared causes, private notes, workload view
- A second chat app, and a second project

The design leaves room for all of these.
