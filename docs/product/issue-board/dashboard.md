# Dashboard

A web page that works well on a phone, since most of the team will use it there.

## Screens

**Agreed 2026-12-23:** the board and issue page follow what works in tools such as Linear, for the parts we have in common. They must still work with 25 team members and 60 open issues.

| Screen | Shows |
|---|---|
| **Issues** | A board or a list, with views: open, mine, waiting. Finished issues are folded away. Grouped by status, by person, or by who we wait for |
| **Issue** | [What it contains](issue.md), then its activity with a box for notes. It opens beside the board, or in full |

- A card shows the number, title, labels, assignee, and what it waits for and how long. No details.
- **Assigning** is one small searchable menu, the same everywhere: me, a few suggested people with a short reason, then everyone with how many issues they have open. Suggestions come from code, not from an AI call.
- Unassigned issues stand out.
- Search covers titles, descriptions, labels and details.
- Anything a team member can tell the bot about an issue can also be done here.
- Changes appear without refreshing the page.
- A change made here is mentioned in the group only if someone there needs to know, such as the submitter when their issue is resolved.
- Any of the bot's changes can be undone.

The other pages are in the [design brief](../dashboard-design.md).

## Who can use it

| Role | Can |
|---|---|
| **Team member** | See and change issues, and pick unassigned ones |
| **Team lead** | Also assign and move anyone's issues |
| **Admin** | Also manage people, interfaces, instructions and what the bot has learned |

- Submitters have no access.
- People sign in with an email and password. See [setting up](../setting-up.md).
- **Agreed:** "Needs approval" is only a tag. Any team member can clear it or mark it approved, and the log says who did.

## Later

- A [form or uploader](../later.md) for confidential details.
- Counts and trends, such as the most common issues.
