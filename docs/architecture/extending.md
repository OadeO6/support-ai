# Extending

**Agreed:** the MVP can be fixed to our use case, but it should become modular and extendable over time.

It is built from separate [modules](modules.md), and everything about one team or event lives in its [project](../product/projects.md).

**Proposed:** keep those boundaries from the start, but build screens for managing many projects only when there is a second one.

| To add | You add | Other modules change? |
|---|---|---|
| A chat app | A [chat adapter](chat-adapters.md) | No |
| An AI account | A provider plug-in | No |
| Guidance for a new kind of issue | A skill, or lessons in chat | No |
| A new ability, such as OCR or searching the platform | A tool | No |
| A different team or event | A project | No |

## Rules that keep this possible

- Nothing about our camp is written into the code. Area councils, issue types and permission rules belong to the camp's project.
- Every tool declares whether it only looks things up or makes a change. Changes always go through the same checks and log.
- Tools that connect to our platform use its API, not its database directly.
