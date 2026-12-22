# ChatGPT

**Checked 2026-12-22** against [OpenAI's page for open-source apps](https://developers.openai.com/siwc/token-sharing-open-source) and Pi's source.

- **Connects with:** account login

## Which login to use

| Login | Pi provider | Notes |
|---|---|---|
| **Sign in with ChatGPT** (preferred) | `openai` | OpenAI's documented route for outside apps |
| Codex login | `openai-codex` | Used by Hermes. Pi describes it as superseded |

The login is made for a browser on the same machine. On a server, the final address may need to be pasted in by hand. Pi currently introduces itself as "Pi" during login.

## Signing in

Run `./support login` in a terminal on the server and follow its three steps. It uses the preferred login above. The login is kept in `~/.config/support-assistant/logins.json`, readable only by this server's user, and is separate from the Codex app's own login.

A ChatGPT plan's allowance is shared with everything else that uses it, including Codex, so a busy group could use up part of it.

## Terms

- Open-source and locally hosted apps may use a person's plan with their permission.
- Paid or remotely hosted apps are sent to an interest form.

**Unclear:** whether a personal cloud server counts as remotely hosted, and whether one person's plan may power a bot answering a group.
