# Background work

**Agreed 2026-12-22:** simple scheduled jobs in our own code, and no sub-agents in the first version. What Pi offers here is covered in [Pi's capabilities](../research/pi-capabilities.md).

The bot does need work that runs in the background. These are ordinary jobs, some of which make one AI call. They are not sub-agents.

## Jobs without AI

| Job | When |
|---|---|
| Follow up with a submitter, approver or assignee | When their part has been quiet too long |
| Post the daily summary | Once a day |
| Return to an AI account | After its limit resets |

These work when every AI account is down.

## Waking up

How the bot checks back, watches for things and looks over open issues is in [waking-up.md](waking-up.md).

## Jobs with AI

**Proposed**

| Job | When | Result |
|---|---|---|
| Review corrections and instructions | After a conversation goes quiet | Lessons saved or suggested |
| Complete the issue memory | An issue is resolved | Cause, fix and who solved it are added |
| Look for patterns | Daily, at a quiet time | Lessons saved or suggested, by [risk](../product/learning.md#saved-straight-away-or-confirmed-first) |
| Tidy lessons | Weekly | Duplicates merged, unused ones archived |

Each job runs for one project at a time. These can wait, so they give way to live messages and run only when there is allowance to spare.

## How

Save each job's due time in the database and check for due jobs every minute. A restart then loses nothing. Before sending, check the message is still needed and hasn't been sent already.
