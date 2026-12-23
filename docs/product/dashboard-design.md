# Dashboard design brief

**Asked for by the owner on 2026-12-23:** first a sitemap and page flow, then designs of some key pages, for approval before anything is built.

**Where:** the owner's [dashboard Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=0-1).

## What it is

One web app for the team behind a support bot. The bot sits in chat groups, records problems people report as issues, and the team works on those issues in the chat, here, or both. The issue board is the main page. Admin pages are in the same app.

Not part of it: the WhatsApp-like simulator, which is a separate app.

## Read first

- [issue-board/](issue-board/README.md), all of it. `dashboard.md` lists the screens, `issue.md` the fields, `lifecycle.md` the statuses and rules, `log.md` the log
- [setting-up.md](setting-up.md), [interfaces.md](interfaces.md), [projects.md](projects.md), [access.md](access.md), [inspector.md](inspector.md)
- [instructions/](instructions/README.md), [learning.md](learning.md), [playbooks.md](playbooks.md)
- The [glossary](../../GLOSSARY.md) for the words to use

## Who uses it

| Person | Sees |
|---|---|
| **Team member** | The board pages of their projects |
| **Admin** | The same, and the project's setup pages. Whoever creates a project is its admin |

People who report problems have no access. Everyone signs in with an email and password.

## Sitemap to start from

Agreed in outline. Improve it where the docs or the flows show a gap, and say what changed.

```
Sign up, sign in
Projects (list, new project)
└── A project
    ├── Board              team, opens first
    │   └── Issue
    ├── Waiting on         team
    ├── People             admin
    ├── Groups and chats   admin
    ├── Instructions       admin
    ├── What it learned    admin
    ├── Ask the inspector  admin
    └── Settings           admin
```

The docs also mention AI accounts and wake-ups, which have no place here yet. Suggest one.

## Part 1: sitemap and page flow

On a Figma page of its own, first in the file:

1. **Sitemap:** every page, grouped, showing which are for the admin only.
2. **Page flow** for these journeys, with decisions and what happens when something goes wrong:
   - A new admin: sign up, create a project, link their number, add a group, write instructions, publish
   - A team member: sign in, find an unassigned issue, take it, resolve it
   - The team lead: see what is stuck, assign it, undo a mistake
   - The admin: see that the bot did something wrong, ask the inspector why, and correct it

## Part 2: key pages

On a second Figma page. Each one for phone (390 wide) and computer (1440 wide). Most of the team will use a phone, so design that first.

1. **Board:** columns New, In progress, Resolved, Closed. On a phone, one column at a time
2. **Issue:** details, what it is waiting for, files, notes, related issues, log with undo, and the actions
3. **Waiting on:** everything held up, grouped by who is holding it up
4. **Groups and chats** (admin): the registered chats, and adding one
5. **Instructions** (admin): the editor

Board and Issue matter most. Do them well before the others. Also show the board when it is empty, and one dialog: moving a card to Closed asks for a reason.

## Rules the design must respect

- The bot never assigns, resolves, closes or approves. Those are actions a team member takes.
- "Needs approval" is a tag, not a status or a column. **Any team member can clear it or mark it approved**, and the log says who did. It never blocks anything by itself.
- Closing needs a reason: duplicate, withdrawn, not an issue, or no reply.
- An issue with an assignee is In progress, and without one is New. Moving a card to In progress asks who is taking it. Anyone on the team can assign, because "lead" is a job in the instructions, not an access level.
- An issue can wait on several things at once, each with who and since when.
- Unassigned and urgent issues stand out. Each member's workload is visible.
- The bot's own memory of an issue isn't shown. The team sees the log and notes.
- Only the admin edits instructions. What the bot learned is kept apart from what the admin wrote.
- A project is a draft, published, paused or archived. Every project has a terminal among its chats, which can't be removed and doesn't count towards publishing.
- Not tied to WhatsApp: a chat can be on any app.
- Nothing about the camp is fixed in the design. Issue types and details belong to each project.

## Style

- Modern, calm and quick to read, for busy people on a phone in a noisy place. Plain English labels.
- One clear direction, not several options. The product has no name or logo yet, so use a plain placeholder.
- Use real components, auto layout, and variables for colours, spacing and text, so it can be built from.
- Readable contrast, and touch targets of at least 44. Never show a status by colour alone.
- Made-up people and details only, such as Ada Obi, Bola Ade, Tunde, Chidi Eze and Musa Bello.

## Second round, 2026-12-23

The first drawings are done. The owner's answers, and what to change:

1. **"Needs approval":** any team member can clear it or mark it approved. The first brief was wrong about this.
2. **Owner and admin are the same person** for now. The app is self-hosted, so there is no "app's owner" role. Show AI accounts and Chat connections as ordinary admin pages, still outside projects because every project uses them.
3. **Joining:** the admin sends an invitation link. Anyone on the team can assign, and moving a card to In progress asks who takes it, as drawn.
4. **Issue types** are in Settings, as drawn. A chat's purpose and rules are edited in Instructions, and only shown in Groups and chats. Whether the bot tells someone that their issue was closed is up to the project's instructions, so it isn't part of the design.
5. **New: writing instructions with the bot.** See [writing with the bot](instructions/writing-with-the-bot.md). On the Instructions page, a clear way to start it, for the whole project, one chat or one rule. Draw, for phone and computer:
   - **The conversation:** the bot asks, with a suggested answer that can be accepted in one tap or answered in the admin's own words. It must feel like talking to a sharp colleague, not filling in a form: no numbered steps, no progress bar, no fixed set of questions.
   - **The draft:** what is new, what changes and from what, what was assumed, and Accept, Edit or Throw away. It can be left and picked up later, so also show how an unfinished draft appears on the Instructions page.
