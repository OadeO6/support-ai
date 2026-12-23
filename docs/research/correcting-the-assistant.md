# Correcting an assistant by talking to it

Checked 2026-12-23. Mostly the companies' own pages, so their claims about results aren't repeated here.

| Finding | Source | What we do |
|---|---|---|
| Asking why, looking at the conversations, changing the text and testing it happen in one chat, which follows you around the app and sees the page you are on. Changes are reviewed line by line, and nothing is live until accepted | [Sierra](https://sierra.ai/blog/redesigning-agent-studio-around-ghostwriter), November 2026 | The [web interface](../product/interfaces.md#web-and-terminal), as a page and a panel |
| Given a conversation that went wrong, it traces the steps, finds the cause (for example guidance that makes the assistant repeat itself), and proposes a rewrite as a difference. Live only on "Apply" | [Intercom Operator](https://venturebeat.com/technology/intercom-now-called-fin-launches-an-ai-agent-whose-only-job-is-managing-another-ai-agent) | [Whose fault was it?](../product/learning.md#whose-fault-was-it) |
| "Update your memory so this doesn't happen again" goes to memory. Standing rules belong in instructions, which rank higher | [Claude in Slack](https://claude.com/docs/claude-tag/users/memory) | The same split |
| All private chats with the owner are one conversation, across web, terminal and WhatsApp. Groups stay separate | [OpenClaw](https://docs.openclaw.ai/concepts/main-session) | Suggested to the owner |
| Labels found freely are matched to ones already in use, and added only if none fits | [Extract, Define, Canonicalize](https://arxiv.org/abs/2404.03868) | [Details and labels](../product/issue-board/issue.md#details) |
| Support tools fill in fields with AI, but an admin defines the fields first. We found none that leaves them open | Plain, ClearFeed, Freshservice, Intercom | Ours stay open, as the owner asked |
