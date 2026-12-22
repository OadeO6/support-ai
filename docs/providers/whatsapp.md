# WhatsApp

There are two ways to connect. **Checked 2026-12-22** except where noted.

| | Normal number | Official API |
|---|---|---|
| **How** | Links to an account like WhatsApp Web, using Baileys | Meta's Cloud API |
| **Existing groups** | Yes | No sign of it in Meta's docs |
| **Group size** | Normal groups | 8 people at most, invite link only |
| **Setup** | Scan a code or enter a pairing code | Business verification and a public web address. Groups also need an Official Business Account |
| **Writing first** | Possible, but raises the ban risk | Only with an approved template once 24 hours have passed since the person's last message |
| **Cost** | None | Meta reportedly charges for ordinary replies since October 2026. Check current prices |
| **Risk** | Unofficial. The number can be banned | Officially supported |

**What this means:** our group needs the normal number. The official API suits direct chats with the team, or submitters if we ever want that.

## What the normal number adapter must handle

- **A shared number.** If it is someone's own number, their messages and the bot's come from the same account. The adapter records what the bot sent, so the two can be told apart.
- **All their other chats.** The connection can see every chat on that number. Unregistered ones are dropped at once and never stored.
- **Two IDs for one person.** WhatsApp may show someone by phone number or by a hidden ID (LID). Both must lead to the same person, or approvals could fail.
- **Being disconnected.** Alert an admin through another interface.

Hermes recommends a separate number for the bot, partly to lower the ban risk. With a personal number, that person could lose their own account.

## Sources

- [Meta: Groups API](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/)
- [Meta: pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Baileys](https://github.com/WhiskeySockets/Baileys)
- [Hermes: WhatsApp](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/messaging/whatsapp.md) and [WhatsApp Cloud](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/messaging/whatsapp-cloud.md)
