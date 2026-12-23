# Life of an issue

## Statuses

| Status | Meaning | Moves on when |
|---|---|---|
| **New** | Recorded, nobody assigned | Someone takes it |
| **In progress** | Someone is responsible | A team member says it is fixed |
| **Resolved** | Fixed | Reopened if the problem comes back |
| **Closed** | Ended without a fix | Reopened if needed |

Closing needs a reason: duplicate, withdrawn, not an issue, or no reply.

## Waiting for

An entry says **what** the issue is waiting for, **who** must provide it and **since when**. It is separate from the status, so one issue can have several at once.

| Waiting for | Who | Cleared when |
|---|---|---|
| Missing details | Submitter | They provide them |
| Approval | Named approver | They approve. If they reject, the assignee is told |
| Guidance | Admin | They answer |
| Something else | Anyone, or an outside party | A team member says so |

The bot follows up with whoever is named. Each entry also counts how often they were asked.

- A missing detail and its entry are one thing, so they can't disagree. When the value arrives, it becomes a [detail](issue.md#details) and the entry ends.
- "Needs approval" is an entry too, shown as a tag. Marking it approved leaves "Approved by Sam".

## Assigning

**Agreed**

- Usually the **team lead assigns** an issue to a member, or a **member picks it** themselves.
- The team lead can also assign by **tagging a member directly in the support group**.
- The bot never assigns anyone. It can suggest a person, such as someone who solved a similar issue, and the team decides.

**Proposed**

- Assigning and picking work in any of the project's team or support groups, and on the board.
- An issue has one assignee, so it is always clear who is responsible. Others can be added as helpers.
- The team lead can move an issue to someone else. A member can ask to hand theirs over.
- If nobody has a new issue after a set time, the bot reminds the team lead, with a suggestion.
- When an issue is assigned, the bot gives that person a short summary, so they don't have to read the whole chat.

### When the team lead tags someone in the support group

> **Ada:** I paid but I haven't got my camp ID
> **Team lead** *(replying to Ada)*: @Tunde
> **Bot:** #042 is with Tunde.

- The bot finds the issue from the message replied to, an issue number, or the conversation just before. If more than one could fit, it asks the lead.
- If the issue isn't on the board yet, the bot opens it and assigns it in one step.
- A tag that is clearly something else, such as "@Tunde, is the portal back up?", assigns nothing.
- The bot's reply in the support group is one short line. Tunde's summary goes to their registered chat or the team group.
- Only the team lead's tag assigns. If another member tags Tunde, Tunde can accept by saying so.
- A wrong guess is easy to fix: "not Tunde, Bola" moves it.

## Resolving

1. A team member says it is fixed, in the chat or on the board.
2. The bot tells the submitter in the group and asks them to say if it isn't.
3. If they say it still isn't working, the bot reopens the issue and tags the assignee.

- **Only the team can resolve an issue.** If a submitter says "it's working now", the bot asks the assignee to confirm.
- Resolving while something is still awaited makes the bot ask first. That includes "needs approval", which any team member can clear or mark approved.
- Reopening keeps the same number and history.

## No reply

If a submitter doesn't answer, the bot reminds them once and then tells the assignee, who decides whether to close it.

**Agreed:** the bot never closes an issue by itself. It suggests, and the team decides.
