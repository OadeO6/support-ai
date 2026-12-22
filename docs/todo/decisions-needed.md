# Decisions needed

## Shapes the design

| Question | Suggested answer | Why it matters |
|---|---|---|
| Does the [issue board design](../product/issue-board/README.md) match how the team works? | Yes, unless changed | Most other parts connect to it |
| Is WhatsApp the first chat app? | Yes, with Telegram after | The group is there and the camp is on |
| Which WhatsApp number would the bot use? | A separate SIM | A banned personal number would cost someone their own account |
| May low-risk lessons be saved without asking? | Yes, listed in the daily summary with an undo | Fewer interruptions, but small mistakes may slip in |
| Which interfaces does the camp project start with? | Support group, team group and one admin chat | Sets who sees what |

## Can wait

| Question | Suggested answer |
|---|---|
| Which AI accounts do we have, and in what order? | OpenCode Go, then ChatGPT, then MiniMax |
| What web address should the dashboard have? | A subdomain on one of our domains |
| Where are files stored? | Cloudflare R2's free allowance. See [media](../architecture/media.md#where-files-are-kept) |
| How long before a follow-up? | One day for people, sooner close to the camp |
| Are the other items marked Proposed in [product/](../product/README.md) right? | Yes, unless changed |
