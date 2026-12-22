# Similar issues

**Agreed**

For each new issue, the bot looks through past ones in the same project, including the discussion and how they were resolved. It uses them in these ways:

| Finds | Does |
|---|---|
| The same person's problem, already reported | Asks the team whether it is a duplicate |
| Several people with the same problem at once | Asks the team whether they share a cause |
| A similar problem, already resolved | Tags someone who resolved one: "Is this similar to #031?" |
| Questions that were needed last time | Asks the submitter for those details now |

It raises the match with the team and does not tell the submitter "this is your answer". A person decides whether it is the same.

How each kind is handled is in [related issues](issue-board/related-issues.md).

**Proposed**

- The bot searches each issue's [memory](issue-board/issue-memory.md), which holds the problem, what was asked, the cause, the fix, any approvals and who resolved it. It opens the full discussion if needed.
- If the person who resolved it is no longer available, tag the current assignee, or the group lead if there is none.
- It links the past issue, so the team can check it.
- If no match is good enough, it says nothing about past issues.
- Personal details from another person's case are never shown to a submitter.

There will be no history on day one. Past chats could be imported to [give it a start](../todo/needed-from-team.md).
