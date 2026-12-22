# Telegram

**Checked 2026-12-22** against Telegram's [bot introduction](https://core.telegram.org/bots), [features](https://core.telegram.org/bots/features), [FAQ](https://core.telegram.org/bots/faq) and [API](https://core.telegram.org/bots/api) pages.

Bots are officially supported in groups. The Telegram adapter must handle these rules, so that nothing else has to:

| Telegram's rule | What the adapter does |
|---|---|
| Bots see few group messages by default (privacy mode) | Registration says to make the bot a group admin, or turn privacy mode off and re-add it |
| A bot can't start a conversation with a person | Registration gives the person a link to open first |
| A link can carry a code of up to 64 characters | Carries the registration code |
| An admin posting anonymously appears as the group | Marks the sender's identity as unknown. [Rules](../product/approvals.md) decide what that allows |
| An upgraded group is given a new ID | Updates the interface, or the bot would go silent |
| Undelivered messages are kept for up to 24 hours | Alerts an admin if the connection is down |
| About 20 messages a minute in one group | Queues and combines messages |
| Files up to 20 MB can be downloaded | Asks for a smaller file |
| Bots don't see other bots' messages | None needed |
