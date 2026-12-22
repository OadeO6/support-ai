# OpenCode Go

**Checked 2026-12-22** against the [Go docs](https://opencode.ai/docs/go/).

- **Connects with:** an API key
- **Limits:** 20% of the monthly allowance per 5 hours and 50% per week, shared with the owner's own coding
- **Extra billing:** keep "Use balance" off, so reaching a limit pauses use instead of charging
- **Data retention:** varies by model. Many keep nothing; some keep data for 30 days or more, and a few free ones may train on it

## Terms

- Chat models are for coding agents and similar traffic, and use is monitored for abuse.
- Clients should use their own name and send a session ID. Pi sends the session ID when given one.
- Decision models may be called by any script.

**Unclear:** whether a small support bot's chat traffic is acceptable.

## Free OpenCode models

Checked 2026-12-22 on OpenCode's [Zen](https://opencode.ai/docs/zen/) and [Go](https://opencode.ai/docs/go/) pages.

- The free chat models outside Go work only inside the OpenCode app. The page says to use Go or paid models from other clients, so our bot can't use them.
- Several of them may use what is sent to improve the model, which doesn't suit names and payment details.
- Go has a few free models of its own, which keep working after the plan's limit is reached. SubQ Savant 1.4 Free reads images and isn't used for training, though requests are kept and may be reviewed for misuse. It could be a last backup for made-up tests, or for real use if the owner accepts that.
