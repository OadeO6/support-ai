# Learning

**Agreed:** the bot improves over time, mainly within each project, so the team doesn't repeat small instructions. It learns from history, interactions, corrections, instructions, guidelines, rules and guardrails. Corrections matter most. When something is unclear, it [asks an admin](guidance.md).

We follow Hermes's method where it fits. See [how Hermes learns](../research/hermes-learning.md).

## Learning by watching

**Agreed:** the bot learns from what the team does, not only from what it is told. If the group lead asks for a payment reference on one kind of issue, the bot asks for it itself the next time, before tagging the lead.

## What it learns from

**Proposed**

| Source | Example | What happens |
|---|---|---|
| **Correction** | "No, #042 isn't a duplicate, the councils are different" | Fixes the mistake now, then changes the guidance that caused it |
| **Instruction** | "Next time, ask for the registration email" | Saved, with a short confirmation |
| **Talking to the [inspector](inspector.md)** | "That was wrong, it should have waited" | Treated like a correction |
| **Admin's answer** | See [guidance](guidance.md) | Saved if the admin says it is general |
| **Permission rule** | "These always need the leader's go-ahead" | Repeated back and confirmed, then enforced by code |
| **Guardrail** | "Never share another person's payment details" | Set by an admin, enforced by code |
| **History and interactions** | The team often has to ask the same question | Suggested, or saved if low-risk |

## Saved straight away, or confirmed first

| Kind | Handling |
|---|---|
| Low-risk, such as what to ask or how to word it | Saved and listed in the daily summary, with an easy undo |
| Affects permission, money, privacy or who decides | A team member confirms first |
| Unclear, or conflicts with an earlier lesson | Asks an admin |

This keeps the team from approving every small thing.

## One-time or always

**Agreed:** allowing something once does not mean it is always allowed.

**Proposed**

- A go-ahead covers only that issue unless the person clearly makes it general, with words such as "always", "from now on" or "for every case like this".
- If it is unclear, treat it as one-time, and ask only if the same thing comes up again.
- One-time go-aheads stay in the issue's log. They are not turned into lessons, even if there are several.

## When rules disagree

What a person wrote always beats what the bot learned. The full order is in [how instructions are applied](instructions/how-it-is-applied.md#which-one-wins).

## Keeping it safe and tidy

- Only the project's team can teach, and only in interfaces that allow it. Submitters' messages are never treated as instructions.
- Each lesson records its source, who gave it and when. Any change can be undone.
- A lesson is a general rule with its reason, not a story about one case.
- Learning the same thing twice strengthens one lesson and does not add another.
- When a lesson is wrong, it is corrected, not followed by a second one that contradicts it.
- Lessons unused for a long time are archived, not deleted.
- "What do you know about camp IDs?" lists lessons. "Forget that" removes one.
