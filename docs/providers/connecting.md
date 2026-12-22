# Connecting an AI account

**Agreed:** any account Pi supports can be used, the way Hermes does it. Whoever runs the bot follows each provider's rules.

| Command | Does |
|---|---|
| `./support login` | Lists every account, signs in or takes a key, lets you choose a model, and checks that it answers |
| `./support accounts` | Shows the models the bot tries, in order. Give names to change the order, or `--sign-out <provider>` |

- The list comes from Pi, so it grows when Pi adds a provider. No code is written for each one.
- On 2026-12-22 it had 6 plans to sign in to (ChatGPT, Grok/X, Kimi, Meta, OpenRouter, Radius) and 41 accounts that use a key, including OpenCode Go and MiniMax.
- Add as many as you like. If one fails or reaches its limit, the next takes over.
- Logins, keys and the chosen order are kept in `~/.config/support-assistant/`, readable only by this server's user. Keys can also be put in the `env` file there.

## Left out

**Claude plans and GitHub Copilot plans.** Pi signs in to these by presenting itself as the company's own app: Claude Code, and Copilot in VS Code. We don't do that, because it can get the account blocked. Their API keys still work. Checked in Pi 1.11.0.
