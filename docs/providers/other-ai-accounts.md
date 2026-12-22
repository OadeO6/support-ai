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

A Claude plan can't be connected, because Pi signs in as Claude Code. See [connecting](connecting.md#left-out). An API key works, but is pay-as-you-go.

## Grok

A Grok or X plan can be connected. Pi's login names Pi as the app, unlike Hermes's, which names Grok's own. Whether xAI permits it is unclear.

## Anything else

Pi works with any service that uses the OpenAI format, given an address, key and model name. The full comparison is in [harness-options.md](../research/harness-options.md#account-support).
