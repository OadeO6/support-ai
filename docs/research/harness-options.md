# Harness options

Checked 2026-12-22 by reading documentation and source code. No logins or model calls were tested. The decision is in [ADR 0003](../adr/0003-pi-and-typescript.md).

A harness is the code around an AI model: it gathers context, calls the model, runs tools and handles failures.

## What mattered

1. Works with subscriptions we already have
2. Our code keeps control of issues and approvals
3. Little to build and maintain
4. Chat apps and AI accounts can be swapped

## Comparison

| Option | For | Against |
|---|---|---|
| **Pi** (chosen) | Wide account support, automatic login renewal, custom login storage, fake provider for tests, MIT | No automatic account switching found. No chat apps |
| **Hermes** | Accounts, switching, Telegram and WhatsApp included. Tools can be limited. MIT | Very large, no supported installable package, login code tied to the rest |
| **Pydantic AI** | Built-in ChatGPT login and model fallback | More account support left to us. Python |
| **OpenCode SDK** | Runs inside an app | Built around coding sessions |
| **LangGraph** | Suits long, multi-step work | More than a bot that makes one decision per message needs. Not researched in depth |
| **All our own code** | Full control | Rebuilds logins and model calls that already exist |

## Account support

| Account | Hermes | Pi |
|---|---|---|
| OpenCode Go | Key | Key |
| ChatGPT | Codex login | "Sign in with ChatGPT", plus the older Codex login |
| MiniMax | Key or account login | Key only |
| Kimi coding plan | Key | Yes, with a login flow |
| GLM (Z.ai) | Key | Key |
| Claude | Yes | Yes |
| Grok subscription | Login | Login |
| Nous Portal | Login | Not found |
| GitHub Copilot | Not found in the lists we read | Login |

Pi also works with any service that uses the OpenAI format, given an address, key and model name.

## How Hermes handles accounts

This is the behaviour we are copying.

1. A list of providers, each with an address and login type.
2. Login by pasted key or by entering a code on the provider's site.
3. Logins saved to a private file and renewed before they expire.
4. Headers and request format adjusted for each provider.
5. An ordered fallback list. A limited account rests until the reset time the provider gives, or for 60 seconds growing to 4 hours if none is given.

## Sources

- [Pi](https://github.com/badlogic/pi-mono), commit `0e3a2b5`, version 1.11.0
- [Hermes Agent](https://github.com/NousResearch/hermes-agent), commit `9d3cb1c`
- [Pydantic AI: ChatGPT login](https://pydantic.dev/docs/ai/models/openai-codex/)
- [OpenCode SDK](https://opencode.ai/docs/sdk/)
