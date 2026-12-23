# Decisions needed

## Shapes the design

| Question | Suggested answer | Why it matters |
|---|---|---|
| Must the bot help at the camp happening now, or be ready for the next event? | To be answered by the owner | If now, WhatsApp comes before the simulator and dashboard |
| Should web, terminal and the admin's own WhatsApp chat be one shared conversation with the bot? | Yes. Something asked on the phone can then be continued on the web | Otherwise each has its own history, and the bot doesn't know what "make it shorter" refers to |
| Which WhatsApp number would the bot use? | A separate SIM | A banned personal number would cost someone their own account |
| Which interfaces does the camp project start with? | Support group, team group and one admin chat | Sets who sees what |

## Can wait

| Question | Suggested answer |
|---|---|
| Which AI account is the second one? ChatGPT is connected | OpenCode Go |
| What web address should the dashboard have? | A subdomain on one of our domains |
| Where are files stored? | Cloudflare R2's free allowance. See [media](../architecture/media.md#where-files-are-kept) |
| How long before a follow-up? | One day for people, sooner close to the camp |
| Are the other items marked Proposed in [product/](../product/README.md) right? | Yes, unless changed |
