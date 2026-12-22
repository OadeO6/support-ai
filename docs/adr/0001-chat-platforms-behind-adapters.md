---
status: accepted
date: 2026-12-22
---

# Work in the group, with each chat app behind an adapter

The bot takes part in the group chat, because that is where people already report issues. Each chat app sits behind an adapter that converts to one common message format, so the core never knows which app it is on. Telegram comes first because it officially supports bots in groups; WhatsApp can follow as another adapter.

## Considered options

- **Private chat with the bot, linked from the group.** Better for privacy and officially supported on WhatsApp, but we want the bot in the group.
- **WhatsApp first.** Matches today's group, but needs an unofficial library and risks a ban.
- **Build directly for Telegram.** Quicker now, but adding WhatsApp would mean reworking the core.

## Consequences

- Features only one app has, such as buttons, need a plain-text alternative.
- One person may have an account on each app, so roles attach to people, not accounts.
- WhatsApp needs two adapters, one for a normal number and one for the official API.
- If the first version runs only on Telegram, the current WhatsApp group must move there.
