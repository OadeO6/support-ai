# Constraints

Limits the design has to work within.

## Set by us

- **No pay-as-you-go AI.** Use subscriptions already paid for, with extra-credit billing off.
- **Work in group chats**, as well as registered direct chats.
- **No contact with unregistered chats**, in either direction.
- **Projects are isolated** from each other by default.
- **Not tied to one chat app.** Telegram and WhatsApp are both planned, and adding another must not need much rework.
- **Follow Hermes's approach for subscriptions.** Whoever runs the bot chooses the accounts and is responsible for each provider's terms.

## Set by the technology

- **Node 22.19 or newer** is required by Pi. This machine had 20.20.2 on 2026-12-22.
- **Each chat app has its own limits.** See [telegram.md](providers/telegram.md) and [whatsapp.md](providers/whatsapp.md). They are handled inside each adapter.
- **Pi has no built-in support for sending PDFs or audio**, and many models can't read them, so PDFs are converted to images and text, and reading voice notes is left for later. See [media](architecture/media.md).
- **AI accounts have usage limits**, and the bot shares them with the owner's own use. See [providers/](providers/README.md).

## Privacy

Messages contain names, payment details and camp IDs.

- Receipts and payment details are shared in the group, so everyone there can see them. The bot asks only for what an issue needs and doesn't repeat those details.
- Send the AI only what it needs for the current message.
- Prefer models with no data retention.
- Keep keys and saved logins out of the repository and readable only by the bot's user.
