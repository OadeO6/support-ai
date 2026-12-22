# Everything to design and build

Updated 2026-12-22. Details of each part are in [product/](../product/README.md) and [architecture/](../architecture/README.md).

| File | Covers |
|---|---|
| [decisions-needed.md](decisions-needed.md) | Open questions for the owner |
| [needed-from-team.md](needed-from-team.md) | Information only the team has |
| [to-test.md](to-test.md) | Things to prove before relying on them |
| [legal.md](legal.md) | Terms, privacy and licences |

## At a glance

| # | Part | Design | Build |
|---|---|---|---|
| 1 | Bot engine | Memory and learning to be approved | Works, and 15 examples pass with a real AI. Most of memory and learning is missing |
| 2 | Simulator | Agreed in words. Screens needed | Not started. A terminal chat exists |
| 3 | Dashboard | Agreed in words. Screens needed | The board, accounts, projects and people work underneath. No pages |
| 4 | Inspector | Agreed in words. Screen needed | What the bot did is recorded. No chat yet |
| 5 | WhatsApp connection | Mostly done | Not started |
| 6 | Running it for real | To decide | Not started |
| 7 | Going live with the camp | Draft instructions exist | Needs the team's input |

## 1. Bot engine: what is left

- [ ] Harder test conversations: messy messages, several people at once, long days, receipts and PDFs
- [ ] A second AI account, so one limit doesn't stop the bot
- [ ] Warn the team before the allowance runs out, not only after
- [ ] [Memory](../architecture/memory.md) for the project, interfaces and people. Only issue memory exists today
- [ ] [Playbooks](../product/playbooks.md) the bot writes and improves
- [ ] [Learning](../product/learning.md) after an issue is resolved, and nightly
- [ ] Asking in order to learn, telling the team, and the admin's yes for risky things
- [ ] Learning from an exported chat or a document

## 2. Simulator

**Screens:** the WhatsApp-like chat view with two chats side by side, choosing who to write as, creating a person, creating a group.

- [ ] Design in Figma, then approval
- [ ] People, groups, private chats and separate histories
- [ ] Replies, tags, reactions, files, editing and deleting
- [ ] Skipping time
- [ ] An API, so conversations can be run from code
- [ ] Connect to a test project as if it were WhatsApp

## 3. Dashboard

**Screens for everyone on the team:** sign up and sign in, project list, board, waiting on, issue page.

**Screens for the admin:** new project, people, interfaces, instruction editor, lessons, wake-ups, AI accounts, project settings.

- [ ] Design in Figma, phone first, then approval
- [ ] Board and issue pages
- [ ] Setting up a project from start to published
- [ ] Instruction editor with older versions and templates
- [ ] AI accounts from the browser, not only the terminal

## 4. Inspector

- [ ] A chat on the project page that explains what the bot did, from its records
- [ ] Corrections go into learning. Problems in the instructions are pointed out to the admin

## 5. WhatsApp connection

- [ ] Link a number by scanning a code, on the dashboard
- [ ] List the groups the number is in
- [ ] Messages, replies, tags, reactions and files, both ways
- [ ] Alert the team if it is disconnected
- [ ] Later: the official API, and Telegram

## 6. Running it for real

- [ ] Run as a service that restarts by itself
- [ ] A web address for the dashboard, with HTTPS
- [ ] Daily backups of the database and files
- [ ] Files in Cloudflare R2, as this server's disk is nearly full
- [ ] A security check before it is on the internet

## 7. Going live with the camp

- [ ] Instructions corrected by the admin, with real names
- [ ] Past WhatsApp chats loaded, and open issues checked by the team
- [ ] The real project created from the test one
- [ ] Watch closely for the first days

## Build order

1. Finish testing the engine
2. Simulator: design, then build
3. Dashboard and inspector: design, then build
4. WhatsApp connection
5. Running it for real, then going live

Simulator and dashboard don't depend on each other, so they can be built in two sessions once both designs are approved.

## Later

Daily summary, asking leaders for approval directly, a private form for confidential details, voice notes, reading member lists, linking to our ticket platform, shared-cause issues, and counts and trends. See [later](../product/later.md).
