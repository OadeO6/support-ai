# Dashboard

A web page that works well on a phone, since most of the team will use it there.

## First version

| Screen | Shows |
|---|---|
| **Board** | Issues in columns by status. Each card shows its number, title, assignee, blockers and how long it has waited |
| **Waiting on** | Everything held up, grouped by person: submitters, approvers, admins, assignees |
| **Issue** | All its [details](issue.md), notes, files, related issues and log |

- Unassigned issues stand out, and each member's workload is visible, so the team lead can assign quickly.
- Search, and filter by assignee, type, area council and status.
- Anything a team member can tell the bot about an issue can also be done here.
- Changes appear without refreshing the page.
- A change made here is mentioned in the group only if someone there needs to know, such as the submitter when their issue is resolved.
- Any of the bot's changes can be undone.

## Who can use it

| Role | Can |
|---|---|
| **Team member** | See and change issues, and pick unassigned ones |
| **Team lead** | Also assign and move anyone's issues |
| **Admin** | Also manage people, interfaces, rules and lessons |

- Submitters have no access.
- People sign in using their registered chat: the bot sends a one-time link there. This avoids passwords and works with any chat app.
- An approval is given in the chat, or on the board by the approver signed in as themselves. Nobody can approve for someone else.

## Later

- Screens for lessons, rules, interfaces and people. Until then, these are managed in chat and by whoever runs the bot.
- A [form or uploader](../later.md) for confidential details.
- Counts and trends, such as the most common issues.
