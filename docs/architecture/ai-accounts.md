# AI accounts

Account logins and model calls come from `@earendil-works/pi-ai`. ([ADR 0003](../adr/0003-pi-and-typescript.md)) What the AI does with them is in [agent.md](agent.md).

## Switching between accounts

Follows Hermes's approach. ([ADR 0004](../adr/0004-existing-subscriptions-with-fallback.md))

1. Use the first available account in the configured order.
2. When one hits a limit, rest it until the reset time it gives, or for a growing delay if it gives none.
3. Try the next account, and return to the first once it recovers.
4. If none are available, use fixed questions.

## Alerts

**Agreed:** the team is told about allowance problems so they can act.

**Proposed:** message an admin when an account passes 70% and 90% of a limit, when the bot switches accounts, and when none are left. OpenCode Go reports usage directly. Other accounts may only show a limit once it is reached, so the bot also counts its own calls.

Background learning uses only spare allowance. It waits when accounts are running low.

## What Pi provides and what we build

| Piece | Source |
|---|---|
| Model calls, provider logins, login renewal | Pi |
| Saving logins to disk (Pi keeps them in memory by default) | We build |
| Switching between accounts | We build |

Pi can also call OpenCode Go's decision models, which pick from fixed answers. They may suit sorting messages. This is [to be tested](../todo/to-test.md).
