# Message handling

**Agreed**

- The bot works only in [registered interfaces](interfaces.md), and understands tags, replies and being tagged itself.
- It asks submitters for clarification directly. For anything that amounts to a decision, it tags a team member.
- AI interprets and suggests. Code checks every change. ([ADR 0002](../adr/0002-ai-proposes-code-decides.md))
- If it isn't sure what to do, it [asks an admin](guidance.md).
- If no AI account is available, it asks fixed questions and keeps tracking issues.

**Proposed**

1. Wait a few seconds, because people often split one report across several messages.
2. Work out what it is: new issue, extra detail, team update, approval, correction, teaching or chatter.
3. Match it to an open issue using the sender, the message replied to and any issue number. If two could fit, ask.
4. For a new issue, look for [similar past cases](similar-issues.md) and load the matching playbook and [lessons](learning.md).
5. Ask for missing details, tag a team member, update the [board](issue-board/README.md), or stay quiet.

## Example

Shown in one place for clarity. In practice, the messages to Tunde and the leader would go to the team group or their own registered chats.

> **Delegate:** Good afternoon, I paid since Friday, I've not seen anything
> **Bot:** Sorry about that, I've opened #042. Please reply with your full name, area council and the date you paid.
> **Delegate:** Ada Obi, Ikeja, 12 June
> **Bot:** Thanks Ada. @Tunde, #042 looks like #031, which you resolved last week. Is it the same problem?
> **Tunde:** yes, but the name on the payment is different. We need her leader's go-ahead
> **Bot:** @IkejaLeader, #042 needs your go-ahead: the payment name doesn't match. Reply approve or reject.

The board now shows #042 assigned to Tunde and blocked by the Ikeja leader's approval.

Submitters give payment references and receipts in the group. The bot asks only for what the issue needs.
