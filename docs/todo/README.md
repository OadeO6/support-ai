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
| 1 | Bot engine | Done | Built, with memory, learning and a terminal for every project. Tested with a real AI |
| 2 | Simulator | Agreed in words. Screens needed | Not started. A simple practice chat exists in the terminal |
| 3 | Dashboard | [Drawn in Figma](../product/dashboard-design.md), two rounds. Waiting for the owner's approval | The board, accounts, projects and people work underneath. No pages |
| 4 | Inspector | Agreed in words. Screen needed | What the bot did is recorded, and the admin can ask the bot about it. No separate session yet |
| 5 | WhatsApp connection | Mostly done | Not started |
| 6 | Running it for real | To decide | Not started |
| 7 | Going live with the camp | Draft instructions exist | Needs the team's input |
| 8 | Skills, tools and connections | Shape agreed. Details to discuss | The bot's own tools, playbooks and general skills work. No outside connections |

## 1. Bot engine: what is left

- [x] Several people at once, Pidgin, stories over several days
- [x] A receipt PDF and a screenshot with a real AI
- [ ] Real photos of receipts, and real messages from the group
- [ ] A second AI account, so one limit doesn't stop the bot
- [ ] Warn the team before the allowance runs out, not only after
- [x] [Memory](../architecture/memory.md) for the project, interfaces, people and issues
- [x] [Playbooks](../product/playbooks.md) the bot writes and improves
- [x] [Learning](../product/learning.md) while working, after an issue is resolved, and nightly
- [x] Asking for clarification, telling the team, and a yes for risky things
- [x] A terminal for every project, where its admin talks to the bot
- [x] A modern [command line](../architecture/command-line.md): menus, Tab completion, help, and making, switching and choosing a default project
- [ ] Repeat the real-AI stories after the terminal change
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

**Screens for the admin:** new project, people, interfaces, instruction editor, what the bot has learned, wake-ups, AI accounts, project settings.

- [ ] Design in Figma, phone first, then approval. Sitemap, page flow and key pages are drawn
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

- [ ] **First:** decide and enforce [which AI accounts and models are allowed](legal.md#before-shipping-which-ai-accounts-and-models-are-allowed)
- [ ] Instructions corrected by the admin, with real names
- [ ] Past WhatsApp chats loaded, and open issues checked by the team
- [ ] The real project created from the test one
- [ ] Watch closely for the first days

## 8. Skills, tools and connections

See [tools and connections](../architecture/connections.md) and [extending](../architecture/extending.md).

- [x] The bot's own tools: board, messages, reactions, search, memory, learning, wake-ups
- [x] Playbooks for each kind of issue, in each project
- [x] General skills that every project can use. The first helps the admin [write their instructions](../product/instructions/writing-with-the-bot.md)
- [ ] Connections to outside systems, each with its own login, per project
- [ ] Choosing which tools may be used in which chat
- [ ] The first connection: looking things up on our ticket platform, through its API

## Build order

1. Finish testing the engine
2. Simulator: design, then build
3. Dashboard and inspector: design, then build
4. WhatsApp connection
5. Running it for real, then going live

Simulator and dashboard don't depend on each other, so they can be built in two sessions once both designs are approved.

## Later

Daily summary, asking leaders for approval directly, a private form for confidential details, voice notes, reading member lists, carrying out fixes, shared-cause issues, and counts and trends. See [later](../product/later.md).
