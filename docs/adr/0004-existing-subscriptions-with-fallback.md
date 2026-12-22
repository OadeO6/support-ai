---
status: accepted
date: 2026-12-22
---

# Use existing subscriptions, with automatic fallback

There is no budget for pay-as-you-go tokens, so the bot runs on subscriptions we already have, connected the way Hermes does it: API key or account login, saved privately, renewed automatically, and tried in a configured order. If all are unavailable, the bot asks fixed questions.

The software makes these connections possible, and whoever runs it is responsible for each provider's terms. Terms change, so they are kept out of the core code. Enforcement is left for later.

## Consequences

- A provider could limit or block an account during the camp. Fallback reduces the harm but does not remove the risk.
- Everything specific to a provider stays in its plug-in or config.
- One sign-in command covers every account Pi supports. Plans that Pi can only reach by posing as another company's app are left out. See [connecting](../providers/connecting.md).
- Current findings are in [providers/](../providers/README.md).
