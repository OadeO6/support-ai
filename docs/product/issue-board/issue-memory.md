# Issue memory

**Agreed:** every issue has its own compact memory, made for the AI and updated regularly. It holds all the context the bot needs to act as one across every chat, and refers to other issues, rules and so on where needed. **It is not for people to read.** The team uses the [log](log.md) and notes.

The structure below is **proposed**, based on [research into agent memory](../../research/issue-memory.md).

## Log and memory

| | Log | Memory |
|---|---|---|
| **Answers** | What happened? | What is true now, and what matters next? |
| **For** | People, and tracing mistakes | The AI |
| **Changes** | Only added to | Items added, replaced or closed |
| **Size** | Grows without limit | Complete first, compact second. Usually a few hundred tokens |

## What the AI sees

```
#042 missing_camp_id | new | assignee:- | tags:-
need: payment_ref=? asked:2 last:m881
have: name=Ada Obi[m870] council=Ikeja[m874] paid_on=2026-12-18[m870 claim] receipt=f12
i3 conflict: payer on receipt "B. Obi" != submitter [f12]
i4 ruling: no pick-up until payment_ref [lead m879, this issue only, team]
i5 person: upset about delay, acknowledge first [m883]
refs: #031 similar, payer name differed, needed approval | L7 ask payment_ref | not #047, same person, roommate change
said: support: asked for payment_ref m875,m881 | team: asked lead who picks up m878
next: if writes again without payment_ref, remind; if still pushing, tag lead
```

`m870` is a message, `f12` a file, `L7` a lesson and `i3` an item in this memory. The AI opens any of them only when it needs the full text.

## How it works

1. **Small separate items, not a paragraph.** Each has an ID, a kind, a value, its source and whether it is confirmed.
2. **Unknowns are written down.** `payment_ref=?` tells the AI exactly what to ask for. What each issue type needs comes from its playbook.
3. **Small changes only.** The AI adds, replaces or closes single items. Code applies the change, and the AI never rewrites the whole memory, because repeated rewriting loses details.
4. **Old facts are replaced, not deleted.** If Ada corrects the date, the new one takes over and the old one is kept out of sight with its history.
5. **Nothing is copied that lives elsewhere.** The first line, and counts such as `asked:2`, are filled in by code from the board and the log, so they can't be out of date.
6. **References say why.** They are stored as links in both directions, so #031 also knows about #042, and a changed lesson leads to the open issues that use it.
7. **Code checks every change.** The source must exist and the item must be of a known kind. If not, the AI is told and tries again.

> **Changing, agreed 2026-12-23:** `need` and `have` move out of this memory and become the issue's [details and waiting entries](issue.md#details) on the board, where the team sees and edits them. The AI is shown them from there, so nothing is stored twice.

## Kinds of item

| Kind | Use |
|---|---|
| `need`, `have` | Details this type of issue requires, missing or known |
| `conflict` | Two things that don't agree |
| `ruling` | A decision, who made it, and whether it is for this issue only |
| `tried` | What was attempted and what happened |
| `person` | Something useful about how to treat the person |
| `refs` | Other issues, lessons, guide sections, files |
| `said` | What the bot has told or asked, whom and in which chat, including anything promised |
| `next` | What should happen next |
| `cause`, `fix` | Added when the issue is resolved |

## When it is updated

- In the same step as handling a message, so there is rarely an extra AI call
- Automatically by code when a file, assignment, tag or status changes
- When the issue is resolved: cause, fix and who solved it. That final version is used for [similar issues](../similar-issues.md)
- If it grows past its size, items that no longer matter are closed

## Acting as one across chats

- The same memory is loaded in whichever chat the issue comes up, so the support group, the team group and direct chats all continue from the same point.
- `said` and `next` stop the bot from asking twice, or promising something in one chat and forgetting it in another.
- Items learned in a team chat or from a note are marked `team`. The bot acts on them everywhere, but doesn't repeat them to submitters.
- One person's memory is never quoted to another submitter.
- Text from submitters is stored as information, never as an instruction.
