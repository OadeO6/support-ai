# Related issues

Three situations look alike but need different handling.

| Situation | Example | What happens |
|---|---|---|
| **Duplicate** | Ada reports her missing camp ID again, or her leader reports it too | The team confirms, the newer one is closed, and its details and files move to the first |
| **Shared cause** | Twenty people got no camp ID because the system was down | Each keeps an issue, linked to one main issue. The team works on the main one |
| **Similar** | Ada's problem looks like Bola's from last week | A link to learn from. Nothing is merged |

**The main test:** the same person with the same problem is a duplicate. Different people are not, even when the cause is the same, because each still needs their own problem fixed.

## Shared cause

- When several alike issues arrive close together, the bot asks the team whether they share a cause.
- Once linked, the bot stops asking each person the same questions and can tell them the team knows.
- When the main issue is resolved, the bot asks whether to resolve the linked ones too, since a few may still need work.

## One report about several people

A leader may write "my 8 delegates haven't received their IDs".

- This is one issue. Its description holds a checklist of the eight people, ticked as each is sorted.
- The bot asks for all the names in one message.
- If some turn out to have a different problem, the team can split them into their own issue.
