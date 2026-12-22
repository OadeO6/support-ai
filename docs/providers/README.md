# Providers

The outside services we depend on, and what their terms say. **Checked 2026-12-22.** Terms change, so re-check before launch. This is a summary, not legal advice.

**Our position:** the software makes connections possible. Whoever runs it picks the accounts and follows their terms. Enforcement in code is left for later. ([ADR 0004](../adr/0004-existing-subscriptions-with-fallback.md))

| Provider | Plan | Terms | Details |
|---|---|---|---|
| OpenCode Go | First version | Unclear for chat | [opencode-go.md](opencode-go.md) |
| ChatGPT | First version | Unclear on a cloud server | [chatgpt.md](chatgpt.md) |
| MiniMax | First version | Meant for individual, interactive use | [other-ai-accounts.md](other-ai-accounts.md) |
| Claude, Grok | Off or later | See file | [other-ai-accounts.md](other-ai-accounts.md) |
| Telegram | Planned | Bots supported | [telegram.md](telegram.md) |
| WhatsApp, normal number | Planned | Unofficial, ban risk | [whatsapp.md](whatsapp.md) |
| WhatsApp, official API | If we get it set up | Supported | [whatsapp.md](whatsapp.md) |

The licences of code we use are in [code-licences.md](code-licences.md). Breaking a provider's terms could mean blocked requests, a limited account or a suspended one.

Tasks are in [todo/legal.md](../todo/legal.md).

For trying the bot without a subscription, see [free accounts for testing](free-for-testing.md).

How to connect any of them is in [connecting.md](connecting.md).
