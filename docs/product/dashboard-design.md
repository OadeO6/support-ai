# Dashboard design brief

**Where:** the owner's [dashboard Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706). The page "New design 1: Screens" is the one being built.

**Third round, agreed 2026-12-23.** The owner rejected the first two rounds. A new generation is drawn on a fresh Figma page, and the old pages are left as they are. The design session and the main session researched it separately, then agreed on this page.

## What was wrong

| The owner said | So now |
|---|---|
| The issue page "pretends to know the nature of all issues" | A plain description, attachments, and [free details](issue-board/issue.md#details). Nothing on the page belongs to one kind of business |
| Instructions are "a complete full-fledged text", not a form | [Two texts](instructions/README.md), read and edited as documents |
| "It is supposed to be called interface" | The word is **Interface** everywhere |
| "What if I have about 20 team members?" | One small searchable menu for assigning |
| A separate place for writing with the bot isn't needed | The web is an [interface of its own](interfaces.md#web-and-terminal), like the terminal |
| The board and cards are poor, and the design isn't intuitive | Learn from Linear and similar tools for the parts we share |

## What it is

One web app for the team behind a support bot. The bot sits in chat groups, records problems people report as issues, and the team works on those issues in the chat, here, or both. The board is the main page. The WhatsApp-like simulator is a separate app.

| Person | Sees |
|---|---|
| **Team member** | The issues of their projects |
| **Admin** | The same, and everything below. Whoever creates a project is its admin |

## Pages

1. **Issues:** board or list, with views. The issue, beside the board or in full
2. **Assistant:** the web interface, as a page and as a panel beside any page
3. **Interfaces:** Web and Terminal always there, then groups and private chats. Each has its instruction set, rule set, [conversation as the bot saw it](asking-why.md#the-conversation-as-the-bot-saw-it), what it learned here, and settings
4. **Instructions:** the project's two texts, a list of the interfaces' texts, versions, and the draft
5. **Learned:** memory and skills, to read, correct, forget or undo, and what waits for a yes
6. **People**
7. **Settings:** time zone, quiet hours, wake-ups, AI accounts, connections to chat apps

On screen the bot is called **Assistant**. In a conversation it goes by the name the project gave it.

## Added or changed since we agreed

Where drawing or building showed something better, with the reason. Tell us if you want one of them back.

| What | Why |
|---|---|
| Resolved stays a column on the board, for this week | Dropping a card there is how you resolve it |
| Red also marks something that failed | It means "look at this now" in both cases |
| Previous and next issue, and Ctrl K to search | Working through a list without going back each time |
| Projects show how many issues wait for you | So you open the right one first |
| Closing as a duplicate offers issues by the same person and ones that look alike | Finding the first one is most of the work |
| An account comes only from a one-time link | Nobody can sign up by themselves, and no email service is needed |
| A related issue is just there, without confirming | It changes nothing by itself, and can be removed |
| React with shadcn components instead of htmx | You asked for shadcn |

## What the assistant can show in a conversation

Only what the code provides:

- What it is doing, by name, such as "Reading the support group", then the whole reply at once
- An issue, live: title, status, assignee
- The messages it means: who, when, which interface, with a link
- What it changed on the board, and what it learned, each with Undo
- Yes or No, only for something risky it learned
- "Your instructions cause this": the exact words, where they are, and what they led to. Then "Work out a change" or "Leave it as it is"
- The draft: changes in place, instruction set and rule set apart, with Accept, Edit, Leave out on each change, and Discard

## Rules the design must respect

- The bot never assigns, resolves, closes or approves. Those are actions a team member takes.
- "Needs approval" is a tag. Any team member can remove it or mark it approved, and the log says who did. It never blocks anything.
- Closing needs a reason: duplicate, withdrawn, not an issue, or no reply.
- An issue with an assignee is In progress, and without one is New. Moving a card to In progress opens the assign menu, and moving it back to New removes the assignee. Anyone on the team can assign.
- An issue can wait for several things at once, each with who and since when.
- Only the admin edits instructions. What the bot learned is kept apart from what the admin wrote.
- A project is a draft, published, paused or archived.
- Not tied to WhatsApp: an interface can be on any app.

## Style

- Modern, calm and quick to read, for busy people on a phone in a noisy place. Plain English labels.
- One clear direction, not several options. The product has no name or logo yet, so use a plain placeholder.
- Colour always means something: one for what the assistant did or proposes, amber for waiting too long, red for urgent.
- Real components, auto layout, and variables for colours, spacing and text, so it can be built from.
- Readable contrast, and touch targets of at least 44. Never show a status by colour alone.
- Made-up people and details only.
- Test each page with unlike businesses, an issue with no details, 25 people, 60 open issues, and an empty project.
