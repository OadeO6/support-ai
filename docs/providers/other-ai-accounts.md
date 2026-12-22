# Other AI accounts

**Checked 2026-12-22.**

## MiniMax

Pi supports its API key but not its account login, which Hermes has. If our plan needs the login, we would write a small plug-in.

From [MiniMax's plan FAQ](https://platform.minimax.io/docs/token-plan/faq):

- The plan is "designed for individual, interactive developer use", and pay-as-you-go is recommended for production. It doesn't say outright whether a bot is allowed.
- Limits apply per 5 hours and per week, depending on the model.
- Using the plan's own key never charges the account balance. Bought credits are used after the included allowance.

The full terms of service have not been read.

## Claude

Hermes's source and our earlier check say outside apps may bill as extra usage. Off by default for that reason.

## Grok

Left for later. Hermes's login sends headers naming Grok's own app. Pi has a different login that names Pi as the referrer. Whether xAI permits it is unclear.

## Anything else

Pi works with any service that uses the OpenAI format, given an address, key and model name. The full comparison is in [harness-options.md](../research/harness-options.md#account-support).
