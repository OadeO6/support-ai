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
| 3 | Dashboard | [Third round](../product/dashboard-design.md) being drawn in Figma, after the owner rejected the first two | The board, accounts, projects and people work underneath. No pages |
| 4 | [Instructions as text](../product/instructions/README.md), flexible issues, and the web interface | Agreed 2026-12-23 | Instructions and issues are built and tested. The web interface comes next |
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

The pages are listed in the [design brief](../product/dashboard-design.md#pages), plus sign up, sign in and the project list.

- [x] Design in Figma. The owner said to start with it, and looks at each part as it is built
- [x] Getting in: one-time links, sign in, the project list, a new project
- [x] Board, lists, one issue, search, filters, a new issue. On a computer and a phone, light and dark
- [x] The Assistant: the web interface, as a page and a panel
- [ ] Interfaces and Instructions: both texts, older versions, the draft, and each conversation as the bot saw it
- [ ] Settings: publishing, quiet hours, AI accounts and their state
- [ ] People and Learned
- [ ] The first steps shown in an empty project

## 4. Instructions as text, flexible issues, and the web interface

What the pages need underneath.

- [x] An instruction set and a rule set for the project and each interface, instead of briefs, rules, guardrails, timings and examples
- [x] Every action names the paragraph, rule, skill or memory item behind it
- [x] A few values that code obeys become settings
- [x] The draft: leave out one change, and fit it onto a text that was edited by hand meanwhile
- [x] Our camp's instructions rewritten
- [ ] All conversations replayed with a real AI. Camp 1, 3, 4, 5, 6, 13, 15 and interview 303 passed on 2026-12-23. Still to do: the other camp stories, 101 to 117, 201 to 203, 301 and 302
- [x] Telling "I learned it" from "your instructions cause this", in code
- [x] The same with a real AI: `support try corrections`, 20 of 20 on 2026-12-23
- [x] Working on instructions from every interface only the admin uses
- [x] An issue's description, details, labels and list of what it waits for, tried with a camp and a parcel company
- [ ] Renaming and merging labels, and a setting for when a wait is late
- [x] Each chat is a conversation of its own, and only the admin can look into the others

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
3. Dashboard: design, then build
4. WhatsApp connection
5. Running it for real, then going live

Simulator and dashboard don't depend on each other, so they can be built in two sessions once both designs are approved.

## Later

Daily summary, asking leaders for approval directly, a private form for confidential details, voice notes, reading member lists, carrying out fixes, shared-cause issues, and counts and trends. See [later](../product/later.md).
