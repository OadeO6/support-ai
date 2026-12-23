# Command line

`support` runs everything. After `./support install`, it works from any folder and Tab completes commands, projects and models.

| Command | What it does |
|---|---|
| `support` | Opens the chat in your default project. The first time, it asks a few questions and makes one |
| `support chat camp` | Opens the project called Camp |
| `support chat "what is still open?"` | Asks one thing and prints the answer |
| `support web` | Opens the pages, with the bot running, at an address only this computer can reach. The first time, it prints a link to create your account. `--link` prints one for a new password |
| `support projects` | Lists your projects. ★ marks the default |
| `support projects new Conference` | Makes a project and opens it |
| `support projects default Camp` | Camp opens first from now on |
| `support models` | Picks the AI model from a list |
| `support login`, `support accounts` | [Connects AI accounts](../providers/connecting.md), and sets their order |
| `support try`, `practice`, `test` | [Trying and testing](engine.md#trying-it) |
| `support help` | Everything, with examples under `support help <command>` |

## In the chat

- **`/`** opens the commands: `/board`, `/memory`, `/instructions`, `/draft`, `/file`, `/project`, `/new`, `/default`, `/model`, `/clear`, `/help` and `/quit`.
- **`/instructions`** starts [working out the instructions together](../product/instructions/writing-with-the-bot.md). Saying it in your own words does the same. **`/draft`** shows the draft, to accept it, edit it in your own text editor (`EDITOR`), or throw it away.
- **Tab** completes a command, then its project, model or file. **`#`** lists open issues and **`@`** lists people.
- **Up and down** go through what was typed before, also from earlier visits. **Shift+Enter** or Alt+Enter adds a line. Lines pasted together stay one message.
- All projects run while the chat is open. The line at the bottom says when another project has something new.
- Until a default is chosen, it is the first project.

## How it is made

| Part | File |
|---|---|
| Commands, their help and Tab completion | `src/cli/main.ts`, with [Commander](https://github.com/tj/commander.js) |
| The chat | `src/cli/chat.ts` |
| How it looks, and lists and questions | `src/cli/ui.ts`, with Pi's terminal library |
| The default project | `cli.json` in the data folder |

Only `chat.ts` and `ui.ts` know the terminal library, so it can be replaced. Text from people and the AI is cleaned first, so it can't control the terminal.
