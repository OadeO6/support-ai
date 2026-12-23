# Dashboard

A web page that works well on a phone, since most of the team will use it there.

## Screens

**Agreed 2026-12-23:** the board and issue page follow what works in tools such as Linear, for the parts we have in common. They must still work with 25 team members and 60 open issues.

| Screen | Shows |
|---|---|
| **Issues** | A board or a list, with views: open, mine, waiting. Resolved is a column with this week's, and older ones on request. Closed is folded. Grouped by status, by person, or by who we wait for |
| **Issue** | [What it contains](issue.md), then its activity with a box for notes. It opens beside the board, or in full |

- A card shows the number, title, labels, assignee, and what it waits for and how long. No details.
- **Assigning** is one small searchable menu, the same everywhere: me, a few suggested people with a short reason, then everyone with how many issues they have open. Suggestions come from code, not from an AI call.
- Unassigned issues stand out.
- **Dragging** a card asks what it has to know. On In progress, who takes it. On Resolved, what fixed it, and it says what is still awaited. Nothing changes before that is answered. Buttons do the same.
- **Order:** urgent first, then what has waited too long, then the newest.
- **Filters:** label, assigned to, reported by, waiting for, interface, urgent, needs approval, and any detail that many issues share. They are in the address, so a link shows someone the same.
- Resolving, closing and assigning show a line with **Undo** for ten seconds. The bot hears of a change only after that.
- When two people change the same text, the second sees both and nothing is lost.
- Search covers titles, descriptions, labels and details.
- Anything a team member can tell the bot about an issue can also be done here.
- Changes appear without refreshing the page.
- A change made here is mentioned in the group only if someone there needs to know, such as the submitter when their issue is resolved.
- Any of the bot's changes can be undone.

The other pages are in the [design brief](../dashboard-design.md).

## Who can use it

| Role | Can |
|---|---|
| **Team member** | See and change issues, and assign them to anyone on the team |
| **Admin** | Also manage people, interfaces, instructions and what the bot has learned |

- Submitters have no access.
- People sign in with an email and password. An account comes only from a one-time link: the admin makes one for someone on the team, and the server prints the first. A forgotten password needs a new link. See [setting up](../setting-up.md).
- **Agreed:** "Needs approval" is only a tag. Any team member can clear it or mark it approved, and the log says who did.

## Later

- A [form or uploader](../later.md) for confidential details.
- Counts and trends, such as the most common issues.
